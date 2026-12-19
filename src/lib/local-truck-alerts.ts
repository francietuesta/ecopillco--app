import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSession } from '@/lib/session';
import { useSimulationFleet } from '@/lib/simulation';
import {
  distanceMeters, SIMULATION_TIME_SCALE, TRUCK_SPEED_MPS, type Coordinate,
} from '@/lib/georeferencing';
import {
  homeCoordinate, homeRoute, loadHomeAddress, subscribeHomeAddress, type HomeAddress,
} from '@/lib/home-address';
import {
  TRUCK_CHANNEL_ID, ensureNotificationPermission, ensureTruckChannel, notificationsModule,
} from '@/lib/push-notifications';
import { TRUCK_ALERT_MODE } from '@/lib/alert-mode';

/**
 * Aviso local «el camión está a 5 minutos».
 *
 * Mientras la app está abierta, calcula la ETA del camión de la ruta del vecino
 * y programa una notificación local en el teléfono. El sistema operativo la
 * muestra con sonido aunque la app se cierre. No necesita servidor, FCM ni APNs.
 *
 * El cálculo usa la misma velocidad de referencia que la simulación (20 km/h) y
 * su escala de tiempo ×5, así que el aviso se adelanta en la misma proporción en
 * que se mueve el camión de prueba.
 */

const TICK_MS = 15_000;
const ETA_TARGET_SECONDS = 5 * 60;
const COOLDOWN_MS = 30 * 60 * 1000;
/** No programa avisos para dentro de más de 30 min reales; se recalcula luego. */
const MAX_WAIT_SECONDS = 30 * 60;
const LOCAL_NOTIFICATION_TYPE = 'camion_cerca_local';

let scheduledNotification: { id: string; routeId: string; targetAt: number } | null = null;
let permissionAsked = false;

/** Distancia recorrida sobre la ruta hasta el punto más cercano al domicilio. */
function metersToClosestPoint(points: Coordinate[], target: Coordinate): number {
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestMeters = 0;
  let accumulated = 0;
  for (let index = 0; index < points.length; index++) {
    if (index > 0) accumulated += distanceMeters(points[index - 1], points[index]);
    const distance = distanceMeters(points[index], target);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestMeters = accumulated;
    }
  }
  return bestMeters;
}

const lastAlertKey = (userId: string, routeId: string) => `ecopillco:camion-alerta:${userId}:${routeId}`;

async function readLastAlertAt(userId: string, routeId: string): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(lastAlertKey(userId, routeId));
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

async function writeLastAlertAt(userId: string, routeId: string, value: number): Promise<void> {
  try {
    await AsyncStorage.setItem(lastAlertKey(userId, routeId), String(value));
  } catch {
    // Sin almacenamiento: el aviso igual se programa.
  }
}

type Notifications = NonNullable<ReturnType<typeof notificationsModule>>;

async function cancelScheduled(N: Notifications): Promise<void> {
  const current = scheduledNotification;
  scheduledNotification = null;
  if (!current) return;
  try {
    await N.cancelScheduledNotificationAsync(current.id);
  } catch {
    // La notificación ya se mostró o el sistema la eliminó.
  }
}

function buildContent(home: HomeAddress, minutes: number) {
  const route = homeRoute(home);
  return {
    title: `🚛 El camión está a ${minutes} min de tu casa`,
    body: `${route.name} · ${route.truck} se acerca a ${home.label}. Ten tus residuos listos.`,
    // El sonido por defecto funciona también en Expo Go; el chime personalizado
    // se usa en los pop-ups de la app.
    sound: 'default' as const,
    data: {
      url: '/citizen-live-map',
      tipo: LOCAL_NOTIFICATION_TYPE,
      ruta_id: home.routeId,
      local: true,
    },
  };
}

export async function sendTestTruckAlert(home: HomeAddress): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = notificationsModule();
  if (!N) return false;
  if (!(await ensureNotificationPermission(true))) return false;
  await ensureTruckChannel();
  try {
    await N.scheduleNotificationAsync({ content: buildContent(home, 5), trigger: null });
    return true;
  } catch {
    return false;
  }
}

export function useLocalTruckAlert(): void {
  const { profile } = useSession();
  const fleet = useSimulationFleet();
  const fleetRef = useRef(fleet);
  const [home, setHome] = useState<HomeAddress | null>(null);

  useEffect(() => { fleetRef.current = fleet; }, [fleet]);

  // Carga el domicilio y se mantiene al día si el vecino lo cambia en la app.
  useEffect(() => {
    let active = true;
    if (!profile || profile.role !== 'ciudadano') {
      // Se difiere para no encadenar renders dentro del efecto.
      void Promise.resolve().then(() => { if (active) setHome(null); });
      return () => { active = false; };
    }
    void loadHomeAddress(profile.id).then((next) => { if (active) setHome(next); });
    const unsubscribe = subscribeHomeAddress((userId, next) => {
      if (active && userId === profile.id) setHome(next);
    });
    return () => { active = false; unsubscribe(); };
  }, [profile]);

  // Si se queda sin domicilio (o cierra sesión), elimina el aviso pendiente.
  useEffect(() => {
    if (home) return;
    const N = notificationsModule();
    if (N) void cancelScheduled(N);
  }, [home]);

  useEffect(() => {
    if (TRUCK_ALERT_MODE !== 'local' || Platform.OS === 'web') return;
    if (!profile || profile.role !== 'ciudadano' || !home) return;
    const N = notificationsModule();
    if (!N) return;

    let active = true;

    const evaluate = async () => {
      if (!active) return;
      const routeId = home.routeId;
      const vehicle = fleetRef.current.find((item) => item.routeId === routeId && item.status === 'en_curso');
      if (!vehicle) {
        await cancelScheduled(N);
        return;
      }

      const route = homeRoute(home);
      const targetMeters = metersToClosestPoint(route.points, homeCoordinate(home));
      const remainingMeters = targetMeters - vehicle.meters;
      if (remainingMeters <= 0) {
        // El camión ya pasó el domicilio en esta vuelta.
        await cancelScheduled(N);
        return;
      }
      const etaSeconds = remainingMeters / TRUCK_SPEED_MPS;
      const now = Date.now();
      const lastAlertAt = await readLastAlertAt(profile.id, routeId);

      // Tras reiniciar la app, adopta una notificación que ya estaba programada.
      if (!scheduledNotification) {
        try {
          const pending = (await N.getAllScheduledNotificationsAsync()).find((item) => {
            const data = item.content.data as Record<string, unknown> | undefined;
            return data?.tipo === LOCAL_NOTIFICATION_TYPE
              && data?.local === true
              && data?.ruta_id === routeId;
          });
          if (pending) {
            const data = pending.content.data as Record<string, unknown> | undefined;
            scheduledNotification = {
              id: pending.identifier,
              routeId,
              targetAt: Number(data?.targetAt) || 0,
            };
          }
        } catch {
          // Si no se pueden leer las programadas, se sigue con el cálculo normal.
        }
      }

      if (etaSeconds <= ETA_TARGET_SECONDS) {
        // Ya se avisó o ya hay un aviso programado para esta vuelta.
        if (now - lastAlertAt < COOLDOWN_MS) return;
        if (!(await ensureNotificationPermission(!permissionAsked))) { permissionAsked = true; return; }
        permissionAsked = true;
        await ensureTruckChannel();
        await cancelScheduled(N);
        await N.scheduleNotificationAsync({
          content: buildContent(home, Math.max(1, Math.round(etaSeconds / 60))),
          trigger: null,
        });
        await writeLastAlertAt(profile.id, routeId, now);
        return;
      }

      // Programa el aviso para el momento en que la ETA llegue a 5 minutos.
      const waitSeconds = Math.max(2, Math.round((etaSeconds - ETA_TARGET_SECONDS) / SIMULATION_TIME_SCALE));
      if (waitSeconds > MAX_WAIT_SECONDS) return;
      const targetAt = now + waitSeconds * 1000;
      if (now - lastAlertAt < COOLDOWN_MS) return;
      if (scheduledNotification
        && scheduledNotification.routeId === routeId
        && Math.abs(scheduledNotification.targetAt - targetAt) < 60_000) {
        return;
      }

      if (!(await ensureNotificationPermission(!permissionAsked))) { permissionAsked = true; return; }
      permissionAsked = true;
      await ensureTruckChannel();
      await cancelScheduled(N);
      try {
        const id = await N.scheduleNotificationAsync({
          content: {
            ...buildContent(home, 5),
            data: { ...buildContent(home, 5).data, targetAt },
          },
          trigger: {
            type: N.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: waitSeconds,
            channelId: TRUCK_CHANNEL_ID,
          },
        });
        scheduledNotification = { id, routeId, targetAt };
        // El cooldown cuenta desde el instante en que debe sonar.
        await writeLastAlertAt(profile.id, routeId, targetAt);
      } catch {
        // Si el sistema rechaza la programación, se reintenta en el próximo ciclo.
      }
    };

    void evaluate();
    const interval = setInterval(() => { void evaluate(); }, TICK_MS);
    return () => { active = false; clearInterval(interval); };
  }, [profile, home]);
}

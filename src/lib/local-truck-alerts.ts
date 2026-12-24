import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSession } from '@/lib/session';
import { useLiveFleet, isLivePositionFresh } from '@/lib/fleet-live';
import { useAppRoutes } from '@/hooks/use-app-routes';
import {
  distanceMeters, routeLength, type Coordinate,
} from '@/lib/georeferencing';
import {
  homeCoordinate, homeRoute, loadHomeAddress, subscribeHomeAddress, type HomeAddress,
} from '@/lib/home-address';
import {
  TRUCK_CHANNEL_ID, ensureNotificationPermission, ensureTruckChannel, notificationsModule,
} from '@/lib/push-notifications';
import { TRUCK_ALERT_MODE } from '@/lib/alert-mode';

/**
 * Avisos locales del camión: 15, 10 y 5 minutos, llegada y recordatorios de
 * calificación 1 y 5 minutos después de que el camión se fue del domicilio.
 *
 * Usa la última posición real del rastreador GPS (`posiciones_flota`, vía
 * `useLiveFleet`) y el trazo de la ruta asignada al domicilio. Mientras la app
 * está abierta se programan las notificaciones locales en el teléfono; el
 * sistema operativo las muestra con sonido aunque la app quede bloqueada o
 * cerrada. No necesita servidor de push, FCM ni APNs.
 *
 * La ETA se estima con una velocidad promedio de 20 km/h sobre el trazo de la
 * ruta; los recordatorios de calificación cuentan minutos reales después de la
 * llegada.
 */

const TICK_MS = 15_000;
const COOLDOWN_MS = 30 * 60 * 1000;
/** No programa avisos para dentro de más de 30 min reales; se recalcula luego. */
const MAX_WAIT_SECONDS = 30 * 60;
const LOCAL_NOTIFICATION_TYPE = 'camion_cerca_local';
/** Velocidad promedio de referencia para estimar la ETA (20 km/h). */
const AVERAGE_SPEED_MPS = 20 / 3.6;

export type TruckAlertStageId =
  | '15min' | '10min' | '5min' | 'llegada' | 'calificar_1min' | 'calificar_5min';

type TruckAlertStage = {
  id: TruckAlertStageId;
  minutes: number;
  etaSeconds: number;
  kind: 'truck' | 'arrival' | 'rating';
  /** Minutos reales después de la salida del camión (solo etapas de calificación). */
  afterArrivalSeconds?: number;
  reminderMinutes?: number;
};

/** Ordenados de mayor a menor anticipación. */
export const TRUCK_ALERT_STAGES: TruckAlertStage[] = [
  { id: '15min', minutes: 15, etaSeconds: 15 * 60, kind: 'truck' },
  { id: '10min', minutes: 10, etaSeconds: 10 * 60, kind: 'truck' },
  { id: '5min', minutes: 5, etaSeconds: 5 * 60, kind: 'truck' },
  { id: 'llegada', minutes: 0, etaSeconds: 0, kind: 'arrival' },
  {
    id: 'calificar_1min', minutes: 0, etaSeconds: 0, kind: 'rating',
    afterArrivalSeconds: 60, reminderMinutes: 1,
  },
  {
    id: 'calificar_5min', minutes: 0, etaSeconds: 0, kind: 'rating',
    afterArrivalSeconds: 300, reminderMinutes: 5,
  },
];

type StageTimestamps = Partial<Record<TruckAlertStageId, number>>;
type ScheduledEntry = { id: string; targetAt: number };

const scheduledByRoute = new Map<string, Map<TruckAlertStageId, ScheduledEntry>>();
/** Rutas que en esta sesión ya estuvieron acercándose al domicilio. */
const approachingRoutes = new Set<string>();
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

const routeKey = (userId: string, routeId: string) => `${userId}:${routeId}`;
const alertStateKey = (userId: string, routeId: string) => `ecopillco:camion-alertas:${userId}:${routeId}`;

async function readAlertState(userId: string, routeId: string): Promise<StageTimestamps> {
  try {
    const raw = await AsyncStorage.getItem(alertStateKey(userId, routeId));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: StageTimestamps = {};
    for (const stage of TRUCK_ALERT_STAGES) {
      const value = Number((parsed as Record<string, unknown>)[stage.id]);
      if (Number.isFinite(value) && value > 0) result[stage.id] = value;
    }
    return result;
  } catch {
    return {};
  }
}

async function writeAlertState(userId: string, routeId: string, state: StageTimestamps): Promise<void> {
  try {
    await AsyncStorage.setItem(alertStateKey(userId, routeId), JSON.stringify(state));
  } catch {
    // Sin almacenamiento: los avisos de esta sesión igual se programan.
  }
}

function isStageRecent(timestamp: number | undefined, now: number): boolean {
  return typeof timestamp === 'number' && Number.isFinite(timestamp) && now - timestamp < COOLDOWN_MS;
}

type Notifications = NonNullable<ReturnType<typeof notificationsModule>>;
type PendingNotification = Awaited<ReturnType<Notifications['getAllScheduledNotificationsAsync']>>[number];

function notificationData(notification: PendingNotification): Record<string, unknown> {
  return (notification.content.data ?? {}) as Record<string, unknown>;
}

function isStageId(value: unknown): value is TruckAlertStageId {
  return TRUCK_ALERT_STAGES.some((stage) => stage.id === value);
}

/** Revisa las notificaciones que ya estaban programadas en el teléfono. */
async function adoptPending(N: Notifications, userId: string, routeId: string): Promise<Map<TruckAlertStageId, ScheduledEntry>> {
  const key = routeKey(userId, routeId);
  let map = scheduledByRoute.get(key);
  if (map) return map;
  map = new Map();
  scheduledByRoute.set(key, map);
  try {
    const pending = await N.getAllScheduledNotificationsAsync();
    for (const item of pending) {
      const data = notificationData(item);
      if (data.tipo !== LOCAL_NOTIFICATION_TYPE || data.local !== true) continue;
      if (data.ruta_id !== routeId) continue;
      if (data.usuario_id && data.usuario_id !== userId) continue;
      if (!isStageId(data.etapa)) {
        // Aviso de una versión anterior: se reemplaza por los avisos nuevos.
        await N.cancelScheduledNotificationAsync(item.identifier).catch(() => undefined);
        continue;
      }
      map.set(data.etapa, {
        id: item.identifier,
        targetAt: Number(data.targetAt) || 0,
      });
    }
  } catch {
    // Si no se pueden leer las programadas, se sigue con el cálculo normal.
  }
  return map;
}

async function cancelScheduledForRoute(
  N: Notifications, userId: string, routeId: string, preserveFollowups = false,
): Promise<void> {
  const key = routeKey(userId, routeId);
  const map = scheduledByRoute.get(key);
  if (!map) return;
  for (const [stageId, entry] of [...map.entries()]) {
    const stage = TRUCK_ALERT_STAGES.find((item) => item.id === stageId);
    if (preserveFollowups && stage && stage.kind !== 'truck') continue;
    try { await N.cancelScheduledNotificationAsync(entry.id); } catch { /* ya se mostró */ }
    map.delete(stageId);
  }
}

async function cancelAllLocalTruckNotifications(N: Notifications, userId?: string): Promise<void> {
  try {
    const pending = await N.getAllScheduledNotificationsAsync();
    for (const item of pending) {
      const data = notificationData(item);
      if (data.tipo !== LOCAL_NOTIFICATION_TYPE) continue;
      if (userId && data.usuario_id && data.usuario_id !== userId) continue;
      await N.cancelScheduledNotificationAsync(item.identifier).catch(() => undefined);
    }
  } catch {
    // Sin acceso a las programadas no hay nada más que cancelar.
  }
  if (!userId) {
    scheduledByRoute.clear();
  } else {
    for (const key of [...scheduledByRoute.keys()]) {
      if (key.startsWith(`${userId}:`)) scheduledByRoute.delete(key);
    }
  }
}

function buildContent(home: HomeAddress, stage: TruckAlertStage, userId?: string | null) {
  const route = homeRoute(home);
  if (stage.kind === 'rating') {
    return {
      title: '¿Cómo fue la recolección?',
      body: stage.reminderMinutes === 1
        ? `${route.name} · ${route.truck} ya pasó por ${home.label}. Califica el servicio.`
        : `${route.name} · ${route.truck} pasó por ${home.label}. Aún puedes calificar el servicio.`,
      sound: 'default' as const,
      data: {
        url: '/rating',
        tipo: LOCAL_NOTIFICATION_TYPE,
        etapa: stage.id,
        ruta_id: home.routeId,
        local: true,
        usuario_id: userId ?? null,
        recordatorio_minutos: stage.reminderMinutes,
        abrir_calificacion: true,
      },
    };
  }
  if (stage.id === 'llegada') {
    return {
      title: '🚛 ¡El camión llegó a tu casa!',
      body: `${route.name} · ${route.truck} está en ${home.label}. Cuéntanos cómo fue el servicio.`,
      sound: 'default' as const,
      data: {
        url: '/rating',
        tipo: LOCAL_NOTIFICATION_TYPE,
        etapa: stage.id,
        ruta_id: home.routeId,
        local: true,
        usuario_id: userId ?? null,
      },
    };
  }
  return {
    title: `🚛 El camión está a ${stage.minutes} min de tu casa`,
    body: `${route.name} · ${route.truck} se acerca a ${home.label}. Ten tus residuos listos.`,
    // El sonido por defecto funciona también en Expo Go; el chime personalizado
    // se usa en los pop-ups de la app.
    sound: 'default' as const,
    data: {
      url: '/citizen-live-map',
      tipo: LOCAL_NOTIFICATION_TYPE,
      etapa: stage.id,
      ruta_id: home.routeId,
      local: true,
      usuario_id: userId ?? null,
      minutos: stage.minutes,
    },
  };
}

export async function sendTestTruckAlert(home: HomeAddress, userId?: string | null): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const N = notificationsModule();
  if (!N) return false;
  if (!(await ensureNotificationPermission(true))) return false;
  await ensureTruckChannel();
  const stage = TRUCK_ALERT_STAGES.find((item) => item.id === '5min') ?? TRUCK_ALERT_STAGES[0];
  try {
    await N.scheduleNotificationAsync({ content: buildContent(home, stage, userId), trigger: null });
    return true;
  } catch {
    return false;
  }
}

export function useLocalTruckAlert(): void {
  const { profile } = useSession();
  const { positions } = useLiveFleet();
  const { routes: appRoutes } = useAppRoutes();
  const positionsRef = useRef(positions);
  const routesRef = useRef(appRoutes);
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [homeLoaded, setHomeLoaded] = useState(false);

  useEffect(() => { positionsRef.current = positions; }, [positions]);
  useEffect(() => { routesRef.current = appRoutes; }, [appRoutes]);

  // Carga el domicilio y se mantiene al día si el vecino lo cambia en la app.
  useEffect(() => {
    let active = true;
    if (!profile || profile.role !== 'ciudadano') {
      void Promise.resolve().then(() => {
        if (!active) return;
        setHome(null);
        setHomeLoaded(true);
      });
      return () => { active = false; };
    }
    void loadHomeAddress(profile.id).then((next) => {
      if (!active) return;
      setHome(next);
      setHomeLoaded(true);
    });
    const unsubscribe = subscribeHomeAddress((userId, next) => {
      if (!active || userId !== profile.id) return;
      setHome(next);
      setHomeLoaded(true);
    });
    return () => { active = false; unsubscribe(); };
  }, [profile]);

  // Si se queda sin domicilio (o cierra sesión), elimina los avisos pendientes.
  useEffect(() => {
    if (!homeLoaded || home) return;
    const N = notificationsModule();
    if (N) void cancelAllLocalTruckNotifications(N, profile?.id);
  }, [home, homeLoaded, profile?.id]);

  useEffect(() => {
    if (TRUCK_ALERT_MODE !== 'local' || Platform.OS === 'web') return;
    if (!profile || profile.role !== 'ciudadano' || !home || !homeLoaded) return;
    const N = notificationsModule();
    if (!N) return;

    const userId = profile.id;
    const routeId = homeRoute(home).id;
    let active = true;
    let permission: boolean | null = null;
    let permissionCheckedAt = 0;

    const ensurePermission = async (): Promise<boolean> => {
      if (permission === true) return true;
      // Si el usuario acaba de conceder o quitar el permiso, se vuelve a leer.
      if (permission === false && Date.now() - permissionCheckedAt < TICK_MS) return false;
      permission = await ensureNotificationPermission(!permissionAsked);
      permissionAsked = true;
      permissionCheckedAt = Date.now();
      if (permission) await ensureTruckChannel();
      return permission;
    };

    const sendImmediate = async (stage: TruckAlertStage): Promise<boolean> => {
      try {
        await N.scheduleNotificationAsync({ content: buildContent(home, stage, userId), trigger: null });
        return true;
      } catch {
        return false;
      }
    };

    const scheduleStage = async (stage: TruckAlertStage, waitSeconds: number, targetAt: number): Promise<ScheduledEntry | null> => {
      const content = buildContent(home, stage, userId);
      try {
        const id = await N.scheduleNotificationAsync({
          content: { ...content, data: { ...content.data, targetAt } },
          trigger: {
            type: N.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: Math.max(1, Math.round(waitSeconds)),
            channelId: TRUCK_CHANNEL_ID,
          },
        });
        return { id, targetAt };
      } catch {
        return null;
      }
    };

    const evaluate = async () => {
      if (!active) return;
      const key = routeKey(userId, routeId);
      const route = routesRef.current.find((item) => item.id === routeId) ?? homeRoute(home);
      const live = positionsRef.current[routeId];
      // Sin posición real vigente del rastreador no hay aviso de proximidad.
      if (!live || !isLivePositionFresh(live) || route.points.length < 2 || routeLength(route.points) <= 0) {
        approachingRoutes.delete(key);
        // Se conservan los recordatorios de calificación que ya iban a sonar.
        await cancelScheduledForRoute(N, userId, routeId, true);
        return;
      }

      const targetMeters = metersToClosestPoint(route.points, homeCoordinate(home));
      const vehicleMeters = metersToClosestPoint(route.points, {
        latitude: live.latitude, longitude: live.longitude,
      });
      const remainingMeters = targetMeters - vehicleMeters;
      const scheduled = await adoptPending(N, userId, routeId);
      const now = Date.now();
      let state = await readAlertState(userId, routeId);
      let stateChanged = false;

      if (remainingMeters <= 0) {
        const wasApproaching = approachingRoutes.has(key)
          || TRUCK_ALERT_STAGES.some((stage) => stage.kind === 'truck' && isStageRecent(state[stage.id], now));
        approachingRoutes.delete(key);
        const arrivedRecently = isStageRecent(state.llegada, now);
        if (wasApproaching && await ensurePermission()) {
          if (!arrivedRecently) {
            // Si la app vio al camión acercarse, avisa la llegada aunque el tick
            // haya caído justo después de pasar el domicilio.
            const arrival = TRUCK_ALERT_STAGES.find((stage) => stage.id === 'llegada')!;
            if (await sendImmediate(arrival)) {
              state.llegada = now;
              stateChanged = true;
            }
          }
          // Programa «¿Cómo fue la recolección?» 1 min y 5 min después de la salida.
          for (const stage of TRUCK_ALERT_STAGES.filter((item) => item.kind === 'rating')) {
            if (isStageRecent(state[stage.id], now)) continue;
            const wait = stage.afterArrivalSeconds ?? 60;
            const targetAt = now + wait * 1000;
            const existing = scheduled.get(stage.id);
            if (existing) {
              if (!state[stage.id]) {
                state[stage.id] = existing.targetAt || targetAt;
                stateChanged = true;
              }
              continue;
            }
            const created = await scheduleStage(stage, wait, targetAt);
            if (created) {
              scheduled.set(stage.id, created);
              state[stage.id] = created.targetAt;
              stateChanged = true;
            }
          }
        }
        // Conserva llegada y recordatorios; solo cancela avisos de proximidad.
        await cancelScheduledForRoute(N, userId, routeId, true);
        if (stateChanged) await writeAlertState(userId, routeId, state);
        return;
      }

      approachingRoutes.add(key);
      const etaSeconds = remainingMeters / AVERAGE_SPEED_MPS;
      // Etapa más cercana que ya se cumple (para no avisar etapas atrasadas).
      const currentStageId: TruckAlertStageId | null = etaSeconds <= 5 * 60
        ? '5min'
        : etaSeconds <= 10 * 60
          ? '10min'
          : etaSeconds <= 15 * 60
            ? '15min'
            : null;

      // Limpia marcas de una vuelta anterior ya vencida.
      for (const stage of TRUCK_ALERT_STAGES) {
        const value = state[stage.id];
        if (typeof value === 'number' && now - value >= COOLDOWN_MS) {
          delete state[stage.id];
          stateChanged = true;
        }
      }

      for (const stage of TRUCK_ALERT_STAGES) {
        if (isStageRecent(state[stage.id], now)) continue;

        const stageMeters = stage.etaSeconds * AVERAGE_SPEED_MPS;
        const remainingToStage = remainingMeters - stageMeters;
        const timeToPickup = remainingMeters / AVERAGE_SPEED_MPS;
        const waitSeconds = stage.kind === 'rating'
          ? timeToPickup + (stage.afterArrivalSeconds ?? 60)
          : remainingToStage / AVERAGE_SPEED_MPS;
        if (waitSeconds > MAX_WAIT_SECONDS) continue;

        if (waitSeconds <= 0) {
          // La etapa ya se cumple: solo se avisa la más cercana y si aún no se
          // había avisado (por ejemplo, si el vecino abrió la app a 4 min).
          if (stage.kind !== 'truck' || stage.id !== currentStageId) continue;
          if (!(await ensurePermission())) return;
          const entry = scheduled.get(stage.id);
          if (entry) {
            await N.cancelScheduledNotificationAsync(entry.id).catch(() => undefined);
            scheduled.delete(stage.id);
          }
          if (await sendImmediate(stage)) {
            state[stage.id] = now;
            stateChanged = true;
          }
          continue;
        }

        const targetAt = now + Math.max(1, Math.round(waitSeconds)) * 1000;
        const existing = scheduled.get(stage.id);
        if (existing && Math.abs(existing.targetAt - targetAt) < 60_000) {
          if (!state[stage.id]) {
            state[stage.id] = existing.targetAt || targetAt;
            stateChanged = true;
          }
          continue;
        }
        if (!(await ensurePermission())) return;
        if (existing) {
          await N.cancelScheduledNotificationAsync(existing.id).catch(() => undefined);
          scheduled.delete(stage.id);
        }
        const created = await scheduleStage(stage, waitSeconds, targetAt);
        if (created) {
          scheduled.set(stage.id, created);
          state[stage.id] = created.targetAt;
          stateChanged = true;
        }
      }

      if (stateChanged) await writeAlertState(userId, routeId, state);
    };

    void evaluate();
    const interval = setInterval(() => { void evaluate(); }, TICK_MS);
    return () => { active = false; clearInterval(interval); };
  }, [appRoutes, profile, home, homeLoaded]);
}

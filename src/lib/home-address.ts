import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ROUTES, distanceMeters, isInsideGeofence, type Coordinate, type DemoRoute } from '@/lib/georeferencing';
import { normalizeRouteId } from '@/lib/route-catalog';
import { supabase } from '@/lib/supabase';
import { TRUCK_ALERT_MODE } from '@/lib/alert-mode';

export type HomeAddress = {
  label: string;
  latitude: number;
  longitude: number;
  routeId: string;
  savedAt: string;
};

const storageKey = (userId: string) => `ecopillco.home:${userId}`;
const REMOTE_TABLE = 'ubicaciones_hogar';

type HomeListener = (userId: string, home: HomeAddress | null) => void;
const homeListeners = new Set<HomeListener>();

/** Avisa a los módulos suscritos cuando el domicilio cambia en esta sesión. */
export function subscribeHomeAddress(listener: HomeListener): () => void {
  homeListeners.add(listener);
  return () => { homeListeners.delete(listener); };
}

function emitHome(userId: string, home: HomeAddress | null): void {
  for (const listener of homeListeners) {
    try { listener(userId, home); } catch { /* un listener no debe romper la app */ }
  }
}

/**
 * Copia el domicilio a Supabase para que el servidor pueda calcular la ETA del
 * camión y enviar la push aunque la app esté cerrada. Es best-effort: si la
 * migración aún no se aplicó, el domicilio sigue guardado en el dispositivo.
 */
async function syncRemoteHome(userId: string, home: HomeAddress): Promise<void> {
  if (TRUCK_ALERT_MODE !== 'remote') return;
  try {
    await supabase.from(REMOTE_TABLE).upsert({
      usuario_id: userId,
      etiqueta: home.label,
      latitud: home.latitude,
      longitud: home.longitude,
      ruta_id: home.routeId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'usuario_id' });
  } catch {
    // Sin tabla o sin conexión: se conserva la copia local.
  }
}

async function readRemoteHome(userId: string): Promise<HomeAddress | null> {
  if (TRUCK_ALERT_MODE !== 'remote') return null;
  try {
    const { data, error } = await supabase
      .from(REMOTE_TABLE)
      .select('etiqueta, latitud, longitud, ruta_id, updated_at')
      .eq('usuario_id', userId)
      .maybeSingle();
    if (error || !data) return null;
    const latitude = Number(data.latitud);
    const longitude = Number(data.longitud);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
    const coordinate = { latitude, longitude };
    return {
      label: typeof data.etiqueta === 'string' && data.etiqueta.trim()
        ? data.etiqueta.trim()
        : 'Mi punto de recolección',
      latitude,
      longitude,
      routeId: normalizeRouteId(String(data.ruta_id || '')) || routeForCoordinate(coordinate).id,
      savedAt: typeof data.updated_at === 'string' ? data.updated_at : '',
    };
  } catch {
    return null;
  }
}

export function homeCoordinate(home: HomeAddress): Coordinate {
  return { latitude: home.latitude, longitude: home.longitude };
}

/** Catálogo activo de rutas (las 6 del catálogo + rutas nuevas creadas en el panel). */
let routeCatalog: DemoRoute[] = DEMO_ROUTES;

/** Mantiene sincronizada la lista dinámica de rutas para asignar domicilios y avisos. */
export function setRouteCatalog(routes: DemoRoute[]): void {
  if (routes.length) routeCatalog = routes;
}

/** Ruta que cubre el punto; si ninguna geocerca lo contiene, la parada más cercana. */
export function routeForCoordinate(coordinate: Coordinate): DemoRoute {
  const inside = routeCatalog.find((route) => route.geofence.length >= 3 && isInsideGeofence(coordinate, route.geofence));
  if (inside) return inside;
  return [...routeCatalog].sort((a, b) => distanceMeters(coordinate, a.referenceStop) - distanceMeters(coordinate, b.referenceStop))[0]
    ?? DEMO_ROUTES[0];
}

export function homeRoute(home: HomeAddress): DemoRoute {
  const routeId = normalizeRouteId(home.routeId);
  return routeCatalog.find((route) => route.id === routeId) ?? routeForCoordinate(homeCoordinate(home));
}

export async function loadHomeAddress(userId: string): Promise<HomeAddress | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (raw) {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === 'object') {
        const stored = value as Partial<HomeAddress>;
        if (typeof stored.latitude === 'number' && typeof stored.longitude === 'number'
          && Math.abs(stored.latitude) <= 90 && Math.abs(stored.longitude) <= 180) {
          const coordinate = { latitude: stored.latitude, longitude: stored.longitude };
          const local: HomeAddress = {
            label: typeof stored.label === 'string' && stored.label.trim() ? stored.label.trim() : 'Mi punto de recolección',
            latitude: coordinate.latitude,
            longitude: coordinate.longitude,
            routeId: typeof stored.routeId === 'string'
              ? normalizeRouteId(stored.routeId) || routeForCoordinate(coordinate).id
              : routeForCoordinate(coordinate).id,
            savedAt: typeof stored.savedAt === 'string' ? stored.savedAt : '',
          };
          // Mantiene la copia del servidor al día para el cálculo de la ETA.
          void syncRemoteHome(userId, local);
          return local;
        }
      }
    }
  } catch {
    // Sigue con la copia remota.
  }

  // Reinstalación o cambio de dispositivo: recupera el domicilio de Supabase.
  const remote = await readRemoteHome(userId);
  if (remote) {
    try { await AsyncStorage.setItem(storageKey(userId), JSON.stringify(remote)); } catch { /* solo copia remota */ }
    emitHome(userId, remote);
  }
  return remote;
}

export async function saveHomeAddress(userId: string, label: string, coordinate: Coordinate): Promise<HomeAddress> {
  const home: HomeAddress = {
    label: label.trim() || 'Mi punto de recolección',
    latitude: coordinate.latitude,
    longitude: coordinate.longitude,
    routeId: routeForCoordinate(coordinate).id,
    savedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(home));
  await syncRemoteHome(userId, home);
  emitHome(userId, home);
  return home;
}

export async function clearHomeAddress(userId: string): Promise<void> {
  await AsyncStorage.removeItem(storageKey(userId));
  emitHome(userId, null);
  if (TRUCK_ALERT_MODE !== 'remote') return;
  try {
    await supabase.from(REMOTE_TABLE).delete().eq('usuario_id', userId);
  } catch {
    // Si no hay red, la copia remota se eliminará en el siguiente intento.
  }
}

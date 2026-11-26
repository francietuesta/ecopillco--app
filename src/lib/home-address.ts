import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ROUTES, distanceMeters, isInsideGeofence, type Coordinate, type DemoRoute } from '@/lib/georeferencing';
import { normalizeRouteId } from '@/lib/route-catalog';

export type HomeAddress = {
  label: string;
  latitude: number;
  longitude: number;
  routeId: string;
  savedAt: string;
};

const storageKey = (userId: string) => `ecopillco.home:${userId}`;

export function homeCoordinate(home: HomeAddress): Coordinate {
  return { latitude: home.latitude, longitude: home.longitude };
}

/** Ruta que cubre el punto; si ninguna geocerca lo contiene, la parada más cercana. */
export function routeForCoordinate(coordinate: Coordinate): DemoRoute {
  const inside = DEMO_ROUTES.find((route) => isInsideGeofence(coordinate, route.geofence));
  if (inside) return inside;
  return [...DEMO_ROUTES].sort((a, b) => distanceMeters(coordinate, a.referenceStop) - distanceMeters(coordinate, b.referenceStop))[0];
}

export function homeRoute(home: HomeAddress): DemoRoute {
  const routeId = normalizeRouteId(home.routeId);
  return DEMO_ROUTES.find((route) => route.id === routeId) ?? routeForCoordinate(homeCoordinate(home));
}

export async function loadHomeAddress(userId: string): Promise<HomeAddress | null> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const stored = value as Partial<HomeAddress>;
    if (typeof stored.latitude !== 'number' || typeof stored.longitude !== 'number') return null;
    if (Math.abs(stored.latitude) > 90 || Math.abs(stored.longitude) > 180) return null;
    const coordinate = { latitude: stored.latitude, longitude: stored.longitude };
    return {
      label: typeof stored.label === 'string' && stored.label.trim() ? stored.label.trim() : 'Mi punto de recolección',
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
      routeId: typeof stored.routeId === 'string'
        ? normalizeRouteId(stored.routeId)
        : routeForCoordinate(coordinate).id,
      savedAt: typeof stored.savedAt === 'string' ? stored.savedAt : '',
    };
  } catch {
    return null;
  }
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
  return home;
}

export async function clearHomeAddress(userId: string): Promise<void> {
  await AsyncStorage.removeItem(storageKey(userId));
}

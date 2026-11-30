import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ROUTES, type Coordinate } from '@/lib/georeferencing';
import { supabase } from '@/lib/supabase';

/**
 * Geocercas del Módulo 1.
 *
 * `geocercas_rutas` acepta un polígono GeoJSON o un corredor (LineString +
 * buffer). El backend evalúa ambos. Desde el panel se puede dibujar el polígono
 * y dejarlo como fuente de verdad para esa ruta.
 */

export type RouteGeofence = {
  id: string;
  routeId: string;
  nombre: string;
  polygon: Coordinate[];
  line: Coordinate[];
  bufferM: number;
  active: boolean;
  updatedAt: string;
  pending?: boolean;
};

const TABLE = 'geocercas_rutas';
const CACHE_KEY = 'ecopillco:geocercas:v1';

export function demoGeofences(): RouteGeofence[] {
  return DEMO_ROUTES.map((route) => ({
    id: `demo-${route.id}`,
    routeId: route.id,
    nombre: route.name,
    polygon: route.geofence,
    line: route.points,
    bufferM: 120,
    active: true,
    updatedAt: '2026-11-29T10:00:00-05:00',
  }));
}

function normalizePoint(value: unknown): Coordinate | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const longitude = Number(value[0]);
  const latitude = Number(value[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function normalizePoints(value: unknown): Coordinate[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizePoint).filter((item): item is Coordinate => item !== null);
}

function normalizeGeofence(row: Record<string, unknown>): RouteGeofence {
  const polygonCoordinates = row.poligono && typeof row.poligono === 'object'
    ? (row.poligono as { coordinates?: unknown }).coordinates
    : null;
  const firstRing = Array.isArray(polygonCoordinates) ? polygonCoordinates[0] : null;
  const lineCoordinates = row.linea && typeof row.linea === 'object'
    ? (row.linea as { coordinates?: unknown }).coordinates
    : null;
  return {
    id: String(row.id || row.ruta_id || ''),
    routeId: String(row.ruta_id || ''),
    nombre: String(row.nombre || row.ruta_id || 'Ruta'),
    polygon: normalizePoints(firstRing),
    line: normalizePoints(lineCoordinates),
    bufferM: Number(row.buffer_m) || 120,
    active: row.activa !== false,
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

async function readCache(): Promise<RouteGeofence[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeGeofence(row))
      .filter((item) => !!item.routeId)
      .slice(0, 100);
  } catch {
    return null;
  }
}

async function writeCache(rows: RouteGeofence[]): Promise<void> {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(rows.slice(0, 100)));
}

export async function loadGeofences(): Promise<RouteGeofence[]> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('ruta_id', { ascending: true })
      .limit(100);
    if (!error && data) {
      const rows = data
        .map((row) => normalizeGeofence(row as Record<string, unknown>))
        .filter((item) => !!item.routeId);
      if (rows.length) {
        await writeCache(rows).catch(() => undefined);
        return rows;
      }
    }
  } catch {
    // Sin conexión o sin migración: se usa la copia local.
  }
  const cached = await readCache();
  if (cached && cached.length) return cached;
  return demoGeofences();
}

export function polygonIsValid(points: Coordinate[]): boolean {
  return points.length >= 3 && points.every((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
}

export function polygonToGeoJSON(points: Coordinate[]) {
  const ring = [...points, points[0]].map((point) => [point.longitude, point.latitude]);
  return { type: 'Polygon', coordinates: [ring] };
}

export async function savePolygonGeofence(input: {
  routeId: string;
  nombre: string;
  points: Coordinate[];
  current: RouteGeofence[];
}): Promise<{ geofence: RouteGeofence; synced: boolean }> {
  if (!polygonIsValid(input.points)) throw new Error('La geocerca necesita al menos tres puntos.');
  const now = new Date().toISOString();
  const geofence: RouteGeofence = {
    id: input.current.find((item) => item.routeId === input.routeId)?.id ?? `local-${input.routeId}`,
    routeId: input.routeId,
    nombre: input.nombre,
    polygon: input.points,
    line: [],
    bufferM: 120,
    active: true,
    updatedAt: now,
    pending: true,
  };
  const next = [geofence, ...input.current.filter((item) => item.routeId !== input.routeId)];
  await writeCache(next).catch(() => undefined);

  const { error } = await supabase.from(TABLE).upsert({
    ruta_id: input.routeId,
    nombre: input.nombre,
    poligono: polygonToGeoJSON(input.points),
    linea: null,
    buffer_m: 120,
    activa: true,
  }, { onConflict: 'ruta_id' });

  if (!error) return { geofence: { ...geofence, pending: false }, synced: true };
  return { geofence, synced: false };
}

export async function resetGeofenceToCorridor(input: {
  routeId: string;
  nombre: string;
  line: Coordinate[];
  current: RouteGeofence[];
}): Promise<{ geofence: RouteGeofence; synced: boolean }> {
  if (input.line.length < 2) throw new Error('La ruta no tiene un trazo para usar como corredor.');
  const now = new Date().toISOString();
  const geofence: RouteGeofence = {
    id: input.current.find((item) => item.routeId === input.routeId)?.id ?? `local-${input.routeId}`,
    routeId: input.routeId,
    nombre: input.nombre,
    polygon: [],
    line: input.line,
    bufferM: 120,
    active: true,
    updatedAt: now,
    pending: true,
  };
  const next = [geofence, ...input.current.filter((item) => item.routeId !== input.routeId)];
  await writeCache(next).catch(() => undefined);

  const { error } = await supabase.from(TABLE).upsert({
    ruta_id: input.routeId,
    nombre: input.nombre,
    poligono: null,
    linea: {
      type: 'LineString',
      coordinates: input.line.map((point) => [point.longitude, point.latitude]),
    },
    buffer_m: 120,
    activa: true,
  }, { onConflict: 'ruta_id' });

  if (!error) return { geofence: { ...geofence, pending: false }, synced: true };
  return { geofence, synced: false };
}

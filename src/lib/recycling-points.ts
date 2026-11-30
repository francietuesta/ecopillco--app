import AsyncStorage from '@react-native-async-storage/async-storage';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';
import { supabase } from '@/lib/supabase';

/**
 * Puntos de reciclaje, acopio y contenedores del distrito.
 *
 * La tabla `puntos_recoleccion` es pública para lectura y la administran los
 * perfiles con permiso `puntos`. Si la migración aún no está aplicada, se usa
 * una copia local y los puntos de demostración.
 */

export type RecyclingPointType = 'reciclaje' | 'acopio' | 'contenedor' | 'punto_critico' | 'otro';

export const RECYCLING_TYPES: {
  id: RecyclingPointType; label: string; icon: string; tone: 'green' | 'blue' | 'amber' | 'gray';
}[] = [
  { id: 'reciclaje', label: 'Punto de reciclaje', icon: '♻️', tone: 'green' },
  { id: 'acopio', label: 'Centro de acopio', icon: '📦', tone: 'blue' },
  { id: 'contenedor', label: 'Contenedor', icon: '🗑️', tone: 'gray' },
  { id: 'punto_critico', label: 'Punto crítico', icon: '⚠️', tone: 'amber' },
  { id: 'otro', label: 'Otro punto', icon: '📍', tone: 'gray' },
];

export type RecyclingPoint = {
  id: string;
  nombre: string;
  tipo: RecyclingPointType;
  latitude: number;
  longitude: number;
  sector: string;
  horario: string;
  descripcion: string;
  activo: boolean;
  updatedAt: string;
  pending?: boolean;
};

export type RecyclingPointDraft = {
  id?: string;
  nombre: string;
  tipo: RecyclingPointType;
  latitude: number;
  longitude: number;
  sector: string;
  horario: string;
  descripcion: string;
  activo: boolean;
};

export const DEMO_RECYCLING_POINTS: RecyclingPoint[] = [
  {
    id: 'demo-recycling-1',
    nombre: 'Punto de segregación · Universitaria',
    tipo: 'reciclaje',
    latitude: -9.9599,
    longitude: -76.2475,
    sector: 'Pillcomarca centro',
    horario: 'Lunes a sábado, 07:00–13:00',
    descripcion: 'Acopio de plástico, papel, cartón, vidrio y metales.',
    activo: true,
    updatedAt: '2026-11-29T10:00:00-05:00',
  },
  {
    id: 'demo-recycling-2',
    nombre: 'Punto de segregación · Juan Velasco',
    tipo: 'reciclaje',
    latitude: -9.9600,
    longitude: -76.2440,
    sector: 'Pillcomarca centro',
    horario: 'Lunes a sábado, 07:00–13:00',
    descripcion: 'Punto frecuente de recolección de residuos aprovechables.',
    activo: true,
    updatedAt: '2026-11-29T10:00:00+00:00',
  },
];

const TABLE = 'puntos_recoleccion';
const CACHE_KEY = 'ecopillco:puntos-recoleccion:v1';

export function recyclingTypeMeta(type: string) {
  return RECYCLING_TYPES.find((item) => item.id === type) ?? RECYCLING_TYPES[0];
}

export function recyclingPointCoordinate(point: RecyclingPoint): Coordinate {
  return { latitude: point.latitude, longitude: point.longitude };
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeType(value: unknown): RecyclingPointType {
  return RECYCLING_TYPES.some((item) => item.id === value) ? value as RecyclingPointType : 'otro';
}

function normalizePoint(row: Record<string, unknown>, pending = false): RecyclingPoint {
  return {
    id: String(row.id || localId()),
    nombre: String(row.nombre || 'Punto de reciclaje'),
    tipo: normalizeType(row.tipo),
    latitude: Number(row.latitud),
    longitude: Number(row.longitud),
    sector: String(row.sector || ''),
    horario: String(row.horario || ''),
    descripcion: String(row.descripcion || ''),
    activo: row.activo !== false,
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
    ...(pending ? { pending: true } : {}),
  };
}

function toRow(draft: RecyclingPointDraft & { id: string }) {
  return {
    id: draft.id,
    nombre: draft.nombre.trim(),
    tipo: draft.tipo,
    latitud: draft.latitude,
    longitud: draft.longitude,
    sector: draft.sector.trim(),
    horario: draft.horario.trim(),
    descripcion: draft.descripcion.trim(),
    activo: draft.activo,
  };
}

async function readCache(): Promise<RecyclingPoint[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizePoint(row))
      .filter((item) => isCoordinate(recyclingPointCoordinate(item)))
      .slice(0, 300);
  } catch {
    return null;
  }
}

async function writeCache(points: RecyclingPoint[]): Promise<void> {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(points.slice(0, 300)));
}

export async function loadRecyclingPoints(): Promise<RecyclingPoint[]> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('nombre', { ascending: true })
      .limit(300);
    if (!error && data) {
      const points = data
        .map((row) => normalizePoint(row as Record<string, unknown>))
        .filter((item) => isCoordinate(recyclingPointCoordinate(item)));
      await writeCache(points).catch(() => undefined);
      return points;
    }
  } catch {
    // Sin conexión o sin migración: se usa la copia local.
  }
  const cached = await readCache();
  return cached && cached.length ? cached : DEMO_RECYCLING_POINTS;
}

export function validateRecyclingPoint(draft: RecyclingPointDraft): string | null {
  if (draft.nombre.trim().length < 3 || draft.nombre.trim().length > 120) {
    return 'Escribe un nombre de 3 a 120 caracteres.';
  }
  if (!isCoordinate(draft)) return 'Marca el punto en el mapa o usa tu ubicación actual.';
  if (draft.sector.trim().length > 120) return 'El sector no puede superar los 120 caracteres.';
  if (draft.horario.trim().length > 160) return 'El horario no puede superar los 160 caracteres.';
  if (draft.descripcion.trim().length > 500) return 'La descripción no puede superar los 500 caracteres.';
  return null;
}

export async function saveRecyclingPoint(
  draft: RecyclingPointDraft,
  current: RecyclingPoint[],
): Promise<{ point: RecyclingPoint; synced: boolean }> {
  const problem = validateRecyclingPoint(draft);
  if (problem) throw new Error(problem);

  const point: RecyclingPoint = {
    id: draft.id || localId(),
    nombre: draft.nombre.trim(),
    tipo: draft.tipo,
    latitude: draft.latitude,
    longitude: draft.longitude,
    sector: draft.sector.trim(),
    horario: draft.horario.trim(),
    descripcion: draft.descripcion.trim(),
    activo: draft.activo,
    updatedAt: new Date().toISOString(),
    pending: true,
  };
  const next = [point, ...current.filter((item) => item.id !== point.id)];
  await writeCache(next).catch(() => undefined);

  const { error } = await supabase.from(TABLE).upsert(toRow(point), { onConflict: 'id' });
  if (!error) {
    const synced = { ...point, pending: false };
    await writeCache([synced, ...current.filter((item) => item.id !== point.id)]).catch(() => undefined);
    return { point: synced, synced: true };
  }
  return { point, synced: false };
}

export async function setRecyclingPointActive(
  id: string,
  activo: boolean,
  current: RecyclingPoint[],
): Promise<{ points: RecyclingPoint[]; synced: boolean }> {
  const points = current.map((item) => item.id === id
    ? { ...item, activo, updatedAt: new Date().toISOString() }
    : item);
  await writeCache(points).catch(() => undefined);
  const { error } = await supabase.from(TABLE).update({ activo }).eq('id', id);
  return { points, synced: !error };
}

export async function deleteRecyclingPoint(
  id: string,
  current: RecyclingPoint[],
): Promise<{ points: RecyclingPoint[]; synced: boolean }> {
  const points = current.filter((item) => item.id !== id);
  await writeCache(points).catch(() => undefined);
  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  return { points, synced: !error };
}

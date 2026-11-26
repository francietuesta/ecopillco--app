import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { normalizeRouteId, normalizeRouteName } from '@/lib/route-catalog';
import { formatKg } from '@/lib/field-records';

/**
 * Control de Pesaje · Conductor.
 *
 * One row per weighing carried out in the field. The weight always travels to
 * Supabase as `peso_kg` (canonical unit), while `peso_ingresado` + `unidad`
 * preserve exactly what the driver typed. Rows created without connection (or
 * before the `registros_pesaje` migration is applied) are queued on the device
 * and retried later, following the same offline-first contract as
 * `registros_campo` and `registros_residuos`.
 */

export type WeightUnit = 'kg' | 't' | 'lb';

export const WEIGHT_UNITS: {
  id: WeightUnit; label: string; short: string; factor: number; hint: string;
}[] = [
  { id: 'kg', label: 'Kilogramos', short: 'kg', factor: 1, hint: '1 kg = 1 kg' },
  { id: 't', label: 'Toneladas', short: 't', factor: 1000, hint: '1 t = 1 000 kg' },
  { id: 'lb', label: 'Libras', short: 'lb', factor: 0.45359237, hint: '1 lb ≈ 0,454 kg' },
];

export type WeighingRecord = {
  id: string;
  conductor_id: string;
  conductor_nombre: string;
  ruta_id: string;
  ruta_nombre: string;
  sector: string;
  usuario_codigo: string;
  usuario_nombre: string;
  peso_kg: number;
  peso_ingresado: number;
  unidad: WeightUnit;
  fecha: string;
  created_at: string;
  /** True when the row is still queued in this device and not yet in Supabase. */
  pending?: boolean;
};

export type NewWeighing = Omit<WeighingRecord, 'id' | 'fecha' | 'created_at' | 'pending'> & { id?: string };

const PENDING_KEY = 'ecopillco:pesajes-pendientes';

export function unitLabel(id: WeightUnit): string {
  return WEIGHT_UNITS.find((unit) => unit.id === id)?.label || 'Kilogramos';
}

export function unitShort(id: WeightUnit): string {
  return WEIGHT_UNITS.find((unit) => unit.id === id)?.short || 'kg';
}

export function unitFactor(id: WeightUnit): number {
  return WEIGHT_UNITS.find((unit) => unit.id === id)?.factor || 1;
}

/** Convert a typed value in the chosen unit into the canonical kilograms. */
export function weightInKg(value: number, unit: WeightUnit): number {
  if (!Number.isFinite(value)) return 0;
  return round2(value * unitFactor(unit));
}

export function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/** Local calendar day (not UTC), used to group the driver's shift. */
export function localDateKey(value: string | Date = new Date()): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return localDateKey(new Date());
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function normalizeUnit(value: unknown): WeightUnit {
  return WEIGHT_UNITS.some((unit) => unit.id === value) ? value as WeightUnit : 'kg';
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeWeighing(row: Record<string, unknown>, pending = false): WeighingRecord {
  const pesoKg = round2(Number(row.peso_kg ?? row.peso ?? row.kg) || 0);
  const unidad = normalizeUnit(row.unidad ?? row.unit);
  const ingresado = round2(Number(row.peso_ingresado ?? row.peso_original) || 0);
  const rutaId = normalizeRouteId(String(row.ruta_id || ''), String(row.ruta_nombre || ''));
  const rutaNombre = normalizeRouteName(String(row.ruta_nombre || ''), rutaId)
    || String(row.ruta_id || 'Ruta asignada');
  return {
    id: String(row.id || localId()),
    conductor_id: String(row.conductor_id || ''),
    conductor_nombre: String(row.conductor_nombre || 'Conductor'),
    ruta_id: rutaId,
    ruta_nombre: rutaNombre,
    sector: String(row.sector || 'Pillcomarca'),
    usuario_codigo: String(row.usuario_codigo || ''),
    usuario_nombre: String(row.usuario_nombre || ''),
    peso_kg: pesoKg,
    peso_ingresado: ingresado > 0 ? ingresado : pesoKg,
    unidad,
    fecha: localDateKey(String(row.fecha || row.created_at || new Date().toISOString())),
    created_at: String(row.created_at || new Date().toISOString()),
    ...(pending ? { pending: true } : {}),
  };
}

function toRow(record: WeighingRecord) {
  return {
    id: record.id,
    conductor_id: record.conductor_id,
    conductor_nombre: record.conductor_nombre,
    ruta_id: record.ruta_id,
    ruta_nombre: record.ruta_nombre,
    sector: record.sector,
    usuario_codigo: record.usuario_codigo.trim() || null,
    usuario_nombre: record.usuario_nombre.trim() || null,
    peso_kg: record.peso_kg,
    peso_ingresado: record.peso_ingresado,
    unidad: record.unidad,
    fecha: record.fecha,
    created_at: record.created_at,
  };
}

async function readPending(): Promise<WeighingRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeWeighing(row, true))
      .slice(0, 200);
  } catch {
    return [];
  }
}

async function writePending(records: WeighingRecord[]): Promise<void> {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(records.slice(0, 200)));
}

/** Remote history. When conductorId is provided it is scoped to that driver. */
export async function fetchWeighings(conductorId?: string): Promise<WeighingRecord[]> {
  let query = supabase
    .from('registros_pesaje')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (conductorId) query = query.eq('conductor_id', conductorId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row) => normalizeWeighing(row as Record<string, unknown>));
}

/** Weighings already captured on this device but not yet accepted by Supabase. */
export async function pendingWeighings(): Promise<WeighingRecord[]> {
  return readPending();
}

export async function saveWeighing(input: NewWeighing): Promise<{ record: WeighingRecord; synced: boolean }> {
  const createdAt = new Date().toISOString();
  const record: WeighingRecord = {
    ...input,
    id: input.id || localId(),
    fecha: localDateKey(),
    created_at: createdAt,
    pending: true,
  };
  const { data, error } = await supabase.from('registros_pesaje').insert(toRow(record)).select('*').single();
  if (!error && data) return { record: normalizeWeighing(data as Record<string, unknown>), synced: true };
  // Missing table, offline device or pending RLS migration: never lose the
  // weighing. It stays queued locally and is retried by syncPendingWeighings().
  const queued = await readPending();
  await writePending([record, ...queued.filter((item) => item.id !== record.id)]);
  return { record, synced: false };
}

/** Retry local records. Returns how many were accepted by Supabase. */
export async function syncPendingWeighings(): Promise<number> {
  const queued = await readPending();
  if (!queued.length) return 0;
  const remaining: WeighingRecord[] = [];
  let synced = 0;
  for (const record of queued) {
    const { error } = await supabase.from('registros_pesaje').insert(toRow(record));
    // 23505 means a previous attempt already reached the server.
    if (!error || error.code === '23505') synced += 1;
    else remaining.push(record);
  }
  await writePending(remaining);
  return synced;
}

export type WeighingSummary = {
  count: number;
  totalKg: number;
  sectors: number;
  withUser: number;
  bySector: { sector: string; kg: number; count: number }[];
};

/** Summarize the driver's shift (records already filtered to one local day). */
export function summarizeWeighings(records: WeighingRecord[]): WeighingSummary {
  const map = new Map<string, { sector: string; kg: number; count: number }>();
  for (const record of records) {
    const current = map.get(record.sector) || { sector: record.sector, kg: 0, count: 0 };
    current.kg += record.peso_kg;
    current.count += 1;
    map.set(record.sector, current);
  }
  return {
    count: records.length,
    totalKg: round2(records.reduce((sum, record) => sum + record.peso_kg, 0)),
    sectors: map.size,
    withUser: records.filter((record) => record.usuario_codigo || record.usuario_nombre).length,
    bySector: Array.from(map.values()).sort((a, b) => b.kg - a.kg),
  };
}

/** Records that belong to the driver's current local calendar day. */
export function weighingsForToday(records: WeighingRecord[], today = localDateKey()): WeighingRecord[] {
  return records.filter((record) => localDateKey(record.fecha || record.created_at) === today);
}

export function formatWeighingTotal(value: number): string {
  return `${formatKg(value)} kg`;
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { formatKg, formatRecordDate } from '@/lib/field-records';

/**
 * Módulo de Tipificación de Residuos.
 *
 * One stop can classify several materials at once. Every selected material is
 * stored as one detailed row in `registros_residuos`, grouped by the
 * `tipificacion_id` generated on the device. When the table or the connection
 * is not available yet, rows are queued locally and retried later, following
 * the same offline-first contract as `registros_campo`.
 */

export type MaterialType = 'plastico' | 'papel' | 'carton' | 'vidrio' | 'metales' | 'otros';
export type MaterialState = 'limpio_seco' | 'mezclado' | 'contaminado';

export const MATERIAL_TYPES: {
  id: MaterialType; label: string; detail: string; icon: string; color: string;
}[] = [
  { id: 'plastico', label: 'Plástico', detail: 'PET / Duro', icon: '♳', color: '#0EA5E9' },
  { id: 'papel', label: 'Papel', detail: 'Hojas y cuadernos', icon: '▤', color: '#6366F1' },
  { id: 'carton', label: 'Cartón', detail: 'Cajas y empaques', icon: '▥', color: '#B45309' },
  { id: 'vidrio', label: 'Vidrio', detail: 'Botellas y frascos', icon: '◇', color: '#059669' },
  { id: 'metales', label: 'Metales', detail: 'Latas / Chatarra', icon: '⚙', color: '#475569' },
  { id: 'otros', label: 'Otros', detail: 'Aprovechables', icon: '♻', color: '#10B981' },
];

export const MATERIAL_STATES: {
  id: MaterialState; label: string; tone: 'green' | 'amber' | 'gray'; icon: string;
}[] = [
  { id: 'limpio_seco', label: 'Limpio / Seco', tone: 'green', icon: '✓' },
  { id: 'mezclado', label: 'Mezclado', tone: 'amber', icon: '≈' },
  { id: 'contaminado', label: 'Contaminado', tone: 'gray', icon: '⚠' },
];

export type WasteTypingItem = { material: MaterialType; kg: number; state: MaterialState };

/** Detailed row, both as returned by Supabase and as queued on the device. */
export type WasteTypingRow = {
  id: string;
  tipificacion_id: string;
  conductor_id: string;
  conductor_nombre: string;
  ruta_id: string;
  sector: string;
  material: MaterialType;
  kg: number;
  state: MaterialState;
  observacion: string;
  created_at: string;
  /** True when the row is still queued in this device and not yet in Supabase. */
  pending?: boolean;
};

export type NewWasteTyping = {
  conductor_id: string;
  conductor_nombre: string;
  ruta_id: string;
  sector: string;
  observacion: string;
  items: WasteTypingItem[];
};

const PENDING_KEY = 'ecopillco:tipificaciones-residuos-pendientes';

export function materialLabel(id: MaterialType): string {
  return MATERIAL_TYPES.find((type) => type.id === id)?.label || 'Residuo';
}

export function materialIcon(id: MaterialType): string {
  return MATERIAL_TYPES.find((type) => type.id === id)?.icon || '♻';
}

export function materialColor(id: MaterialType): string {
  return MATERIAL_TYPES.find((type) => type.id === id)?.color || '#10B981';
}

export function stateLabel(id: MaterialState): string {
  return MATERIAL_STATES.find((state) => state.id === id)?.label || 'Limpio / Seco';
}

export function stateTone(id: MaterialState): 'green' | 'amber' | 'gray' {
  return MATERIAL_STATES.find((state) => state.id === id)?.tone || 'green';
}

export { formatKg, formatRecordDate };

function normalizeMaterial(value: unknown): MaterialType {
  return MATERIAL_TYPES.some((type) => type.id === value) ? value as MaterialType : 'otros';
}

function normalizeState(value: unknown): MaterialState {
  return MATERIAL_STATES.some((state) => state.id === value) ? value as MaterialState : 'limpio_seco';
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeRow(row: Record<string, unknown>, pending = false): WasteTypingRow {
  return {
    id: String(row.id || localId()),
    tipificacion_id: String(row.tipificacion_id || localId()),
    conductor_id: String(row.conductor_id || ''),
    conductor_nombre: String(row.conductor_nombre || 'Conductor'),
    ruta_id: String(row.ruta_id || ''),
    sector: String(row.sector || 'Pillcomarca'),
    material: normalizeMaterial(row.material ?? row.tipo_material),
    kg: Number(row.kg ?? row.peso_kg) || 0,
    state: normalizeState(row.state ?? row.estado_material),
    observacion: String(row.observacion || ''),
    created_at: String(row.created_at || new Date().toISOString()),
    ...(pending ? { pending: true } : {}),
  };
}

function toRow(row: WasteTypingRow) {
  return {
    id: row.id,
    tipificacion_id: row.tipificacion_id,
    conductor_id: row.conductor_id,
    conductor_nombre: row.conductor_nombre,
    ruta_id: row.ruta_id,
    sector: row.sector,
    tipo_material: row.material,
    peso_kg: row.kg,
    estado_material: row.state,
    observacion: row.observacion,
    created_at: row.created_at,
  };
}

async function readPending(): Promise<WasteTypingRow[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeRow(row, true))
      .slice(0, 300);
  } catch {
    return [];
  }
}

async function writePending(rows: WasteTypingRow[]): Promise<void> {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(rows.slice(0, 300)));
}

/** Remote history. When conductorId is provided it is scoped to that driver. */
export async function fetchWasteTyping(conductorId?: string): Promise<WasteTypingRow[]> {
  let query = supabase
    .from('registros_residuos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(400);
  if (conductorId) query = query.eq('conductor_id', conductorId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row) => normalizeRow(row as Record<string, unknown>));
}

/** Rows captured on this device but not yet accepted by Supabase. */
export async function pendingWasteTyping(): Promise<WasteTypingRow[]> {
  return readPending();
}

export async function saveWasteTyping(input: NewWasteTyping): Promise<{
  rows: WasteTypingRow[]; synced: boolean; tipificacionId: string;
}> {
  const tipificacionId = localId();
  const createdAt = new Date().toISOString();
  const rows: WasteTypingRow[] = input.items.map((item) => ({
    id: localId(),
    tipificacion_id: tipificacionId,
    conductor_id: input.conductor_id,
    conductor_nombre: input.conductor_nombre,
    ruta_id: input.ruta_id,
    sector: input.sector,
    material: item.material,
    kg: item.kg,
    state: item.state,
    observacion: input.observacion,
    created_at: createdAt,
    pending: true,
  }));

  const { data, error } = await supabase.from('registros_residuos').insert(rows.map(toRow)).select('*');
  if (!error && data?.length) {
    return { rows: data.map((row) => normalizeRow(row as Record<string, unknown>)), synced: true, tipificacionId };
  }

  // Missing migration, offline device or pending RLS: never lose the field
  // typification. Rows stay queued locally until syncPendingWasteTyping().
  const queued = await readPending();
  const ids = new Set(rows.map((row) => row.id));
  await writePending([...rows, ...queued.filter((item) => !ids.has(item.id))]);
  return { rows, synced: false, tipificacionId };
}

/** Retry local rows. Returns how many were accepted by Supabase. */
export async function syncPendingWasteTyping(): Promise<number> {
  const queued = await readPending();
  if (!queued.length) return 0;
  const remaining: WasteTypingRow[] = [];
  let synced = 0;
  for (const row of queued) {
    const { error } = await supabase.from('registros_residuos').insert(toRow(row));
    // 23505 means a previous attempt already reached the server. The unique
    // (tipificacion_id, tipo_material) constraint makes retries idempotent.
    if (!error || error.code === '23505') synced += 1;
    else remaining.push(row);
  }
  await writePending(remaining);
  return synced;
}

export type WasteTypingStop = {
  tipificacion_id: string;
  sector: string;
  conductor_nombre: string;
  created_at: string;
  totalKg: number;
  items: WasteTypingRow[];
  pending: boolean;
};

/** Group detailed rows into the stop (parada) that produced them. */
export function groupWasteTyping(rows: WasteTypingRow[]): WasteTypingStop[] {
  const map = new Map<string, WasteTypingStop>();
  for (const row of rows) {
    const current = map.get(row.tipificacion_id);
    if (current) {
      current.items.push(row);
      current.totalKg += row.kg;
      if (row.pending) current.pending = true;
      if (row.created_at > current.created_at) current.created_at = row.created_at;
    } else {
      map.set(row.tipificacion_id, {
        tipificacion_id: row.tipificacion_id,
        sector: row.sector,
        conductor_nombre: row.conductor_nombre,
        created_at: row.created_at,
        totalKg: row.kg,
        items: [row],
        pending: !!row.pending,
      });
    }
  }
  return Array.from(map.values())
    .map((stop) => ({
      ...stop,
      items: stop.items.slice().sort(
        (a, b) => MATERIAL_TYPES.findIndex((type) => type.id === a.material)
          - MATERIAL_TYPES.findIndex((type) => type.id === b.material),
      ),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type WasteTypingSummary = {
  rows: number;
  totalKg: number;
  stops: number;
  byMaterial: { id: MaterialType; label: string; kg: number; count: number }[];
  byState: { id: MaterialState; label: string; kg: number; count: number }[];
};

export function summarizeWasteTyping(rows: WasteTypingRow[]): WasteTypingSummary {
  const byMaterial = MATERIAL_TYPES.map((type) => {
    const matches = rows.filter((row) => row.material === type.id);
    return {
      id: type.id,
      label: type.label,
      kg: matches.reduce((sum, row) => sum + row.kg, 0),
      count: matches.length,
    };
  });
  const byState = MATERIAL_STATES.map((state) => {
    const matches = rows.filter((row) => row.state === state.id);
    return {
      id: state.id,
      label: state.label,
      kg: matches.reduce((sum, row) => sum + row.kg, 0),
      count: matches.length,
    };
  });
  return {
    rows: rows.length,
    totalKg: rows.reduce((sum, row) => sum + row.kg, 0),
    stops: new Set(rows.map((row) => row.tipificacion_id)).size,
    byMaterial,
    byState,
  };
}

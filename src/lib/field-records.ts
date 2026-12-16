import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { normalizeRouteId } from '@/lib/route-catalog';
import { uploadImage } from '@/lib/storage-upload';
import { safeUploadName } from '@/lib/upload-guard';

export type WasteType = 'plastico' | 'papel' | 'carton' | 'vidrio' | 'metales';
export type IncidenceType = 'normal' | 'obstruccion_vial' | 'rechazo_material' | 'problema_operativo';

export const WASTE_TYPES: { id: WasteType; label: string; icon: string; color: string }[] = [
  { id: 'plastico', label: 'Plástico', icon: '♳', color: '#0F62D6' },
  { id: 'papel', label: 'Papel', icon: '▤', color: '#4F9CFF' },
  { id: 'carton', label: 'Cartón', icon: '▥', color: '#F28A1E' },
  { id: 'vidrio', label: 'Vidrio', icon: '◇', color: '#0E7490' },
  { id: 'metales', label: 'Metales', icon: '⚙', color: '#64748B' },
];

export const INCIDENCES: { id: IncidenceType; label: string; tone: 'green' | 'amber' | 'gray' | 'blue'; icon: string }[] = [
  { id: 'normal', label: 'Normal', tone: 'green', icon: '✓' },
  { id: 'obstruccion_vial', label: 'Obstrucción vial', tone: 'amber', icon: '⚠' },
  { id: 'rechazo_material', label: 'Rechazo de material', tone: 'gray', icon: '⊘' },
  { id: 'problema_operativo', label: 'Problema operativo', tone: 'blue', icon: '⚙' },
];

export type FieldRecord = {
  id: string;
  conductor_id: string;
  conductor_nombre: string;
  ruta_id: string;
  sector: string;
  /** Nombre del ciudadano cuyo DNI se validó en el registro operativo. */
  ciudadano_nombre: string;
  /** DNI de 8 dígitos del ciudadano atendido. */
  ciudadano_dni: string;
  tipo_residuo: WasteType;
  kg: number;
  incidencia: IncidenceType;
  observacion: string;
  evidencia_url: string | null;
  created_at: string;
  /** El administrador marcó la incidencia como atendida. */
  atendido?: boolean;
  /** True when the row is still queued in this device and not yet in Supabase. */
  pending?: boolean;
};

export type NewFieldRecord = Omit<FieldRecord, 'id' | 'created_at' | 'pending'> & { id?: string };

const PENDING_KEY = 'ecopillco:registros-campo-pendientes';

export function wasteLabel(id: WasteType): string {
  return WASTE_TYPES.find((type) => type.id === id)?.label || 'Residuo';
}

export function incidenceLabel(id: IncidenceType): string {
  return INCIDENCES.find((incidence) => incidence.id === id)?.label || 'Normal';
}

export function incidenceTone(id: IncidenceType): 'green' | 'amber' | 'gray' | 'blue' {
  return INCIDENCES.find((incidence) => incidence.id === id)?.tone || 'green';
}

export function formatKg(value: number): string {
  const rounded = Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
  return String(rounded).replace('.', ',');
}

export function formatRecordDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalizeWaste(value: unknown): WasteType {
  return WASTE_TYPES.some((type) => type.id === value) ? value as WasteType : 'plastico';
}

function normalizeIncidence(value: unknown): IncidenceType {
  return INCIDENCES.some((incidence) => incidence.id === value) ? value as IncidenceType : 'normal';
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeRecord(row: Record<string, unknown>, pending = false): FieldRecord {
  return {
    id: String(row.id || localId()),
    conductor_id: String(row.conductor_id || ''),
    conductor_nombre: String(row.conductor_nombre || 'Conductor'),
    ruta_id: normalizeRouteId(String(row.ruta_id || '')),
    sector: String(row.sector || 'Pillcomarca'),
    ciudadano_nombre: String(row.ciudadano_nombre || ''),
    ciudadano_dni: String(row.ciudadano_dni || ''),
    tipo_residuo: normalizeWaste(row.tipo_residuo),
    kg: Number(row.kg) || 0,
    incidencia: normalizeIncidence(row.incidencia),
    observacion: String(row.observacion || ''),
    evidencia_url: typeof row.evidencia_url === 'string' && row.evidencia_url ? row.evidencia_url : null,
    created_at: String(row.created_at || new Date().toISOString()),
    atendido: row.atendido === true,
    ...(pending ? { pending: true } : {}),
  };
}

function toRow(record: FieldRecord) {
  return {
    id: record.id,
    conductor_id: record.conductor_id,
    conductor_nombre: record.conductor_nombre,
    ruta_id: record.ruta_id,
    sector: record.sector,
    ciudadano_nombre: record.ciudadano_nombre,
    ciudadano_dni: record.ciudadano_dni,
    tipo_residuo: record.tipo_residuo,
    kg: record.kg,
    incidencia: record.incidencia,
    observacion: record.observacion,
    evidencia_url: record.evidencia_url,
    created_at: record.created_at,
  };
}

async function readPending(): Promise<FieldRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeRecord(row, true))
      .slice(0, 100);
  } catch {
    return [];
  }
}

async function writePending(records: FieldRecord[]): Promise<void> {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(records.slice(0, 100)));
}

/** Remote history. When conductorId is provided it is scoped to that driver. */
export async function fetchFieldRecords(conductorId?: string): Promise<FieldRecord[]> {
  let query = supabase
    .from('registros_campo')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (conductorId) query = query.eq('conductor_id', conductorId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row) => normalizeRecord(row as Record<string, unknown>));
}

/** Records already captured on this device but not yet accepted by Supabase. */
export async function pendingFieldRecords(): Promise<FieldRecord[]> {
  return readPending();
}

export async function saveFieldRecord(input: NewFieldRecord): Promise<{ record: FieldRecord; synced: boolean }> {
  const record: FieldRecord = {
    ...input,
    id: input.id || localId(),
    created_at: new Date().toISOString(),
    pending: true,
  };
  const { data, error } = await supabase.from('registros_campo').insert(toRow(record)).select('*').single();
  if (!error && data) return { record: normalizeRecord(data as Record<string, unknown>), synced: true };
  // Missing table, offline device or pending RLS migration: never lose the field
  // record. It stays queued locally and is retried by syncPendingFieldRecords().
  const queued = await readPending();
  await writePending([record, ...queued.filter((item) => item.id !== record.id)]);
  return { record, synced: false };
}

/** Retry local records. Returns how many were accepted by Supabase. */
export async function syncPendingFieldRecords(): Promise<number> {
  const queued = await readPending();
  if (!queued.length) return 0;
  const remaining: FieldRecord[] = [];
  let synced = 0;
  for (const record of queued) {
    const { error } = await supabase.from('registros_campo').insert(toRow(record));
    if (!error || error.code === '23505') synced += 1;
    else remaining.push(record);
  }
  await writePending(remaining);
  return synced;
}

/**
 * Marca una incidencia de conductor como atendida (o la reabre) desde el panel.
 * Devuelve synced=false cuando la columna aún no existe o no hay conexión; la
 * pantalla mantiene el cambio local para que el filtro siga siendo útil.
 */
export async function resolveFieldRecord(id: string, atendido: boolean): Promise<{ synced: boolean }> {
  if (id.startsWith('demo-')) return { synced: false };
  try {
    const { error } = await supabase.from('registros_campo').update({ atendido }).eq('id', id);
    if (error) throw error;
    return { synced: true };
  } catch {
    return { synced: false };
  }
}

/** Elimina una incidencia/registro de campo desde el panel administrativo. */
export async function deleteFieldRecord(id: string): Promise<void> {
  const pending = (await readPending()).filter((item) => item.id !== id);
  await writePending(pending);
  if (id.startsWith('demo-') || id.startsWith('local-')) return;
  const { data, error } = await supabase.from('registros_campo').delete().eq('id', id).select('id');
  if (error) {
    if (error.code === '42501') {
      throw new Error('Tu cuenta no tiene permiso para eliminar incidencias. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en Supabase.');
    }
    throw new Error('No se pudo eliminar la incidencia. Revisa la conexión y tus permisos.');
  }
  if (!data || !data.length) {
    throw new Error('La incidencia no se eliminó: falta permiso de borrado en Supabase. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en el SQL Editor.');
  }
}

/**
 * Upload the evidence to the public `evidencias` bucket. If the bucket or its
 * policies are not deployed yet, the record is still saved without the photo.
 */
export async function uploadEvidence(uri: string, userId: string): Promise<string | null> {
  return uploadImage({
    uri,
    bucket: 'evidencias',
    label: 'La evidencia',
    path: (extension) => safeUploadName(userId, extension),
  });
}

export type FieldSummary = {
  count: number;
  totalKg: number;
  incidents: number;
  byWaste: { id: WasteType; label: string; kg: number; count: number }[];
  byIncidence: { id: IncidenceType; label: string; count: number }[];
  byConductor: { id: string; name: string; kg: number; count: number; incidents: number }[];
};

export function summarizeFieldRecords(records: FieldRecord[]): FieldSummary {
  const byWaste = WASTE_TYPES.map((type) => {
    const matches = records.filter((record) => record.tipo_residuo === type.id);
    return { id: type.id, label: type.label, kg: matches.reduce((sum, record) => sum + record.kg, 0), count: matches.length };
  });
  const byIncidence = INCIDENCES.map((incidence) => ({
    id: incidence.id,
    label: incidence.label,
    count: records.filter((record) => record.incidencia === incidence.id).length,
  }));
  const conductorMap = new Map<string, { id: string; name: string; kg: number; count: number; incidents: number }>();
  for (const record of records) {
    const key = record.conductor_id || record.conductor_nombre;
    const current = conductorMap.get(key) || { id: key, name: record.conductor_nombre || 'Conductor', kg: 0, count: 0, incidents: 0 };
    current.kg += record.kg;
    current.count += 1;
    if (record.incidencia !== 'normal') current.incidents += 1;
    conductorMap.set(key, current);
  }
  return {
    count: records.length,
    totalKg: records.reduce((sum, record) => sum + record.kg, 0),
    incidents: records.filter((record) => record.incidencia !== 'normal').length,
    byWaste,
    byIncidence,
    byConductor: Array.from(conductorMap.values()).sort((a, b) => b.kg - a.kg),
  };
}

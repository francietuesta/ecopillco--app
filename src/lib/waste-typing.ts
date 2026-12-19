import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { formatKg, formatRecordDate, uploadEvidence } from '@/lib/field-records';

/**
 * Módulo de Tipificación de Residuos.
 *
 * One stop can classify several materials at once. Every selected material is
 * stored as one detailed row in `registros_residuos`, grouped by the
 * `tipificacion_id` generated on the device. When the table or the connection
 * is not available yet, rows are queued locally and retried later, following
 * the same offline-first contract as `registros_campo`.
 */

export type MaterialType =
  | 'carton_a'
  | 'carton_b'
  | 'plastico_duro'
  | 'botella_vidrio'
  | 'plastico_pet'
  | 'lata_entera'
  | 'plastico_pvc'
  | 'latas_entera'
  | 'papel_mixto'
  | 'botella_plastico'
  | 'recipiente_aluminio'
  | 'latillas_chicas'
  | 'tetrapack'
  | 'lechosos'
  | 'chatarra'
  | 'papel_blanco'
  | 'fil_blanco'
  | 'ollas'
  | 'fil_color'
  | 'jebe_manguera'
  | 'cobre'
  | 'fierro_alambres'
  | 'otros';

export type MaterialState = 'limpio_seco' | 'mezclado' | 'contaminado';

export type MaterialGroup = 'carton_papel' | 'aluminio_tetrapack' | 'fierro_cobre' | 'otros';

export const MATERIAL_GROUPS: {
  id: MaterialGroup; label: string; detail: string; tint: string;
}[] = [
  { id: 'carton_papel', label: 'Cartón, plásticos y papel', detail: 'Bloque amarillo del manifiesto', tint: '#FEF9C3' },
  { id: 'aluminio_tetrapack', label: 'Aluminio, tetrapack y chatarra', detail: 'Bloque celeste del manifiesto', tint: '#DBEAFE' },
  { id: 'fierro_cobre', label: 'Fierro, cobre y otros metales', detail: 'Bloque rosado del manifiesto', tint: '#FCE7F3' },
  { id: 'otros', label: 'Otros aprovechables', detail: 'Categoría adicional para casos no listados', tint: '#F1F5F9' },
];
/** Camión recolector or source-separation (segregación) with a QR code. */
export type WasteTypingKind = 'recoleccion' | 'segregacion';

export const WASTE_TYPING_KINDS: {
  id: WasteTypingKind; label: string; detail: string; icon: string;
}[] = [
  { id: 'recoleccion', label: 'Camión recolector', detail: 'Residuos recogidos en la parada.', icon: '🚛' },
  { id: 'segregacion', label: 'Segregación', detail: 'Material separado en origen; escanea el QR del vecino.', icon: '♻️' },
];

/**
 * Categorías simples para el formulario del conductor. Agrupan el catálogo
 * detallado del manifiesto en seis opciones fáciles de elegir y cada una se
 * guarda con un material válido de `registros_residuos`.
 */
export const SIMPLE_MATERIAL_CATEGORIES: {
  label: string; material: MaterialType; icon: string; color: string;
}[] = [
  { label: 'Papel', material: 'papel_mixto', icon: '📄', color: '#0284C7' },
  { label: 'Cartón', material: 'carton_a', icon: '📦', color: '#B45309' },
  { label: 'Plástico', material: 'plastico_pet', icon: '🧴', color: '#2563EB' },
  { label: 'Vidrio', material: 'botella_vidrio', icon: '🍾', color: '#0E7490' },
  { label: 'Metal', material: 'chatarra', icon: '🔩', color: '#4B5563' },
  { label: 'Otros', material: 'otros', icon: '♻️', color: '#F28A1E' },
];

export const MATERIAL_TYPES: {
  id: MaterialType; label: string; detail: string; icon: string; color: string; group: MaterialGroup;
}[] = [
  { id: 'carton_a', label: 'Cartón A', detail: 'Corrugado', icon: '▥', color: '#B45309', group: 'carton_papel' },
  { id: 'carton_b', label: 'Cartón B', detail: 'Empaques', icon: '▤', color: '#D97706', group: 'carton_papel' },
  { id: 'plastico_duro', label: 'Plástico duro', detail: 'Duro', icon: '♳', color: '#0F62D6', group: 'carton_papel' },
  { id: 'botella_vidrio', label: 'Botella vidrio', detail: 'Botellas', icon: '◇', color: '#0E7490', group: 'carton_papel' },
  { id: 'plastico_pet', label: 'Plástico PET', detail: 'PET', icon: '♳', color: '#2563EB', group: 'carton_papel' },
  { id: 'lata_entera', label: 'Lata entera', detail: 'Entera', icon: '◉', color: '#64748B', group: 'carton_papel' },
  { id: 'plastico_pvc', label: 'Plástico PVC', detail: 'PVC', icon: '▣', color: '#1D4ED8', group: 'carton_papel' },
  { id: 'latas_entera', label: 'Latas entera', detail: 'Enteras', icon: '◎', color: '#475569', group: 'carton_papel' },
  { id: 'papel_mixto', label: 'Papel mixto', detail: 'Mixto', icon: '▤', color: '#0284C7', group: 'carton_papel' },
  { id: 'botella_plastico', label: 'Botella plástico', detail: 'Botellas', icon: '♳', color: '#0EA5E9', group: 'aluminio_tetrapack' },
  { id: 'recipiente_aluminio', label: 'Recipiente aluminio', detail: 'Aluminio', icon: '◈', color: '#94A3B8', group: 'aluminio_tetrapack' },
  { id: 'latillas_chicas', label: 'Latillas chicas', detail: 'Latillas', icon: '▭', color: '#6B7280', group: 'aluminio_tetrapack' },
  { id: 'tetrapack', label: 'Tetrapack', detail: 'Tetra Pak', icon: '▧', color: '#F59E0B', group: 'aluminio_tetrapack' },
  { id: 'lechosos', label: 'Lechosos', detail: 'Envases', icon: '▢', color: '#94A3B8', group: 'aluminio_tetrapack' },
  { id: 'chatarra', label: 'Chatarra', detail: 'Metal', icon: '⚙', color: '#4B5563', group: 'aluminio_tetrapack' },
  { id: 'papel_blanco', label: 'Papel blanco', detail: 'Blanco', icon: '▤', color: '#64748B', group: 'aluminio_tetrapack' },
  { id: 'fil_blanco', label: 'FIL blanco', detail: 'FIL', icon: '⌁', color: '#9CA3AF', group: 'fierro_cobre' },
  { id: 'ollas', label: 'Ollas', detail: 'Metal', icon: '◍', color: '#B45309', group: 'fierro_cobre' },
  { id: 'fil_color', label: 'FIL color', detail: 'FIL', icon: '⌁', color: '#DC2626', group: 'fierro_cobre' },
  { id: 'jebe_manguera', label: 'Jebe y manguera', detail: 'Jebe', icon: '〰', color: '#111827', group: 'fierro_cobre' },
  { id: 'cobre', label: 'Cobre', detail: 'Metal', icon: '◉', color: '#C2410C', group: 'fierro_cobre' },
  { id: 'fierro_alambres', label: 'Fierro y alambres', detail: 'Fierro', icon: '⛓', color: '#374151', group: 'fierro_cobre' },
  { id: 'otros', label: 'Otros', detail: 'Aprovechables', icon: '♻', color: '#F28A1E', group: 'otros' },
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
  tipo_registro: WasteTypingKind;
  codigo_segregacion: string;
  evidencia_url: string | null;
  observacion: string;
  created_at: string;
  /** True when the row is still queued in this device and not yet in Supabase. */
  pending?: boolean;
  /** Local photo that still needs to be uploaded before the row can sync. */
  evidencia_local?: string | null;
};

export type NewWasteTyping = {
  conductor_id: string;
  conductor_nombre: string;
  ruta_id: string;
  sector: string;
  observacion: string;
  tipo_registro: WasteTypingKind;
  codigo_segregacion: string;
  /** Local image URI; it is uploaded to the evidencias bucket during save/sync. */
  evidencia_local?: string | null;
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
  return MATERIAL_TYPES.find((type) => type.id === id)?.color || '#F28A1E';
}

export function stateLabel(id: MaterialState): string {
  return MATERIAL_STATES.find((state) => state.id === id)?.label || 'Limpio / Seco';
}

export function stateTone(id: MaterialState): 'green' | 'amber' | 'gray' {
  return MATERIAL_STATES.find((state) => state.id === id)?.tone || 'green';
}

export function typingKindLabel(id: WasteTypingKind): string {
  return WASTE_TYPING_KINDS.find((kind) => kind.id === id)?.label || 'Camión recolector';
}

export { formatKg, formatRecordDate };

function normalizeKind(value: unknown): WasteTypingKind {
  return value === 'segregacion' ? 'segregacion' : 'recoleccion';
}

/** Categorías antiguas que se guardaron antes del catálogo del manifiesto. */
const LEGACY_MATERIALS: Record<string, MaterialType> = {
  plastico: 'plastico_pet',
  papel: 'papel_mixto',
  carton: 'carton_a',
  vidrio: 'botella_vidrio',
  metales: 'chatarra',
};

export function normalizeMaterial(value: unknown): MaterialType {
  if (typeof value === 'string') {
    if (MATERIAL_TYPES.some((type) => type.id === value)) return value as MaterialType;
    return LEGACY_MATERIALS[value] ?? 'otros';
  }
  return 'otros';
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
    tipo_registro: normalizeKind(row.tipo_registro ?? row.tipoRegistro),
    codigo_segregacion: String(row.codigo_segregacion ?? row.codigoSegregacion ?? ''),
    evidencia_url: typeof (row.evidencia_url ?? row.evidenciaUrl) === 'string' && (row.evidencia_url ?? row.evidenciaUrl)
      ? String(row.evidencia_url ?? row.evidenciaUrl)
      : null,
    observacion: String(row.observacion || ''),
    created_at: String(row.created_at || new Date().toISOString()),
    ...(pending ? { pending: true } : {}),
    ...(typeof row.evidencia_local === 'string' && row.evidencia_local
      ? { evidencia_local: row.evidencia_local }
      : {}),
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
    tipo_registro: row.tipo_registro,
    codigo_segregacion: row.codigo_segregacion,
    evidencia_url: row.evidencia_url,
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
  rows: WasteTypingRow[]; synced: boolean; tipificacionId: string; evidenciaUrl: string | null;
}> {
  const tipificacionId = localId();
  const createdAt = new Date().toISOString();
  const codigoSegregacion = input.codigo_segregacion.trim().toUpperCase();
  const localPhoto = input.tipo_registro === 'segregacion' ? (input.evidencia_local?.trim() || null) : null;

  // Upload the segregation evidence before inserting. If it cannot be uploaded
  // (offline or missing bucket), the rows stay queued with the local URI and a
  // later sync retries the upload instead of losing the photo.
  let evidenciaUrl: string | null = null;
  let pendingPhoto = localPhoto;
  if (localPhoto) {
    evidenciaUrl = await uploadEvidence(localPhoto, input.conductor_id);
    if (evidenciaUrl) pendingPhoto = null;
  }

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
    tipo_registro: input.tipo_registro,
    codigo_segregacion: input.tipo_registro === 'segregacion' ? codigoSegregacion : '',
    evidencia_url: input.tipo_registro === 'segregacion' ? evidenciaUrl : null,
    observacion: input.observacion,
    created_at: createdAt,
    pending: true,
    ...(pendingPhoto ? { evidencia_local: pendingPhoto } : {}),
  }));

  if (pendingPhoto) {
    const queued = await readPending();
    const ids = new Set(rows.map((row) => row.id));
    await writePending([...rows, ...queued.filter((item) => !ids.has(item.id))]);
    return { rows, synced: false, tipificacionId, evidenciaUrl };
  }

  const { data, error } = await supabase.from('registros_residuos').insert(rows.map(toRow)).select('*');
  if (!error && data?.length) {
    return {
      rows: data.map((row) => normalizeRow(row as Record<string, unknown>)),
      synced: true,
      tipificacionId,
      evidenciaUrl,
    };
  }

  // Missing migration, offline device or pending RLS: never lose the field
  // typification. Rows stay queued locally until syncPendingWasteTyping().
  const queued = await readPending();
  const ids = new Set(rows.map((row) => row.id));
  await writePending([...rows, ...queued.filter((item) => !ids.has(item.id))]);
  return { rows, synced: false, tipificacionId, evidenciaUrl };
}

/** Retry local rows. Returns how many were accepted by Supabase. */
export async function syncPendingWasteTyping(): Promise<number> {
  const queued = await readPending();
  if (!queued.length) return 0;
  const remaining: WasteTypingRow[] = [];
  const uploaded = new Map<string, string | null>();
  let synced = 0;
  for (const row of queued) {
    let next = row;
    if (row.evidencia_local && !row.evidencia_url) {
      if (!uploaded.has(row.evidencia_local)) {
        uploaded.set(row.evidencia_local, await uploadEvidence(row.evidencia_local, row.conductor_id));
      }
      const url = uploaded.get(row.evidencia_local) ?? null;
      if (!url) { remaining.push(row); continue; }
      next = { ...row, evidencia_url: url, evidencia_local: null };
    }
    const { error } = await supabase.from('registros_residuos').insert(toRow(next));
    // 23505 means a previous attempt already reached the server. The unique
    // (tipificacion_id, tipo_material) constraint makes retries idempotent.
    if (!error || error.code === '23505') synced += 1;
    else remaining.push(next);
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
  tipo_registro: WasteTypingKind;
  codigo_segregacion: string;
  evidencia_url: string | null;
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
      if (!current.codigo_segregacion && row.codigo_segregacion) current.codigo_segregacion = row.codigo_segregacion;
      if (!current.evidencia_url && row.evidencia_url) current.evidencia_url = row.evidencia_url;
    } else {
      map.set(row.tipificacion_id, {
        tipificacion_id: row.tipificacion_id,
        sector: row.sector,
        conductor_nombre: row.conductor_nombre,
        created_at: row.created_at,
        totalKg: row.kg,
        tipo_registro: row.tipo_registro,
        codigo_segregacion: row.codigo_segregacion,
        evidencia_url: row.evidencia_url,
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

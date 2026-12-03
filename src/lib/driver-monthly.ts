import {
  fetchFieldRecords, incidenceLabel, pendingFieldRecords, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import { fetchWasteTyping, materialLabel, pendingWasteTyping, type WasteTypingRow } from '@/lib/waste-typing';
import { fetchWeighings, pendingWeighings, round2, type WeighingRecord } from '@/lib/weighing';
import {
  loadMySupportRequests, supportCategory, supportStatus, type SupportRequest,
} from '@/lib/support-requests';

/**
 * Control mensual del conductor.
 *
 * Reúne lo que el conductor va registrando en los tres módulos de campo
 * (registro operativo, tipificación de residuos y control de pesaje) más los
 * reportes de incidentes que envía a la municipalidad. Todo se calcula en el
 * dispositivo para que el resumen aparezca aunque no haya conexión.
 */

export type DriverActivityItemKind = 'campo' | 'pesaje' | 'tipificacion' | 'incidencia';

export type DriverActivityItem = {
  id: string;
  kind: DriverActivityItemKind;
  /** ISO date used to sort and show the activity. */
  at: string;
  title: string;
  detail: string;
  kg: number;
  /** False for incident reports, which do not carry a weight. */
  hasKg: boolean;
};

export type DriverActivity = {
  fieldRecords: FieldRecord[];
  weighings: WeighingRecord[];
  typing: WasteTypingRow[];
  incidents: SupportRequest[];
  /** Rows saved on this device that still wait to sync with Supabase. */
  pending: number;
  /** True when some remote module could not be read (offline or missing table). */
  incomplete: boolean;
};

export type DriverMonthSummary = {
  kg: number;
  fieldKg: number;
  typingKg: number;
  weighingKg: number;
  records: number;
  fieldRecords: number;
  typingStops: number;
  weighings: number;
  incidents: number;
  fieldIncidents: number;
  reportedIncidents: number;
  /** Distinct citizens served: DNI, segregation code or program user. */
  citizens: number;
  pending: number;
  incomplete: boolean;
};

export const EMPTY_DRIVER_ACTIVITY: DriverActivity = {
  fieldRecords: [], weighings: [], typing: [], incidents: [], pending: 0, incomplete: false,
};

/** Month moved `offset` months away from `reference` (negative = past). */
export function shiftMonth(reference: Date, offset: number): Date {
  return new Date(reference.getFullYear(), reference.getMonth() + offset, 1);
}

export function monthLabel(reference: Date): string {
  const text = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(reference);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseDate(value: string): Date | null {
  const dayKey = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dayKey) return new Date(Number(dayKey[1]), Number(dayKey[2]) - 1, Number(dayKey[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** True when the ISO value falls in the same local month as `reference`. */
export function isSameMonth(value: string, reference: Date): boolean {
  const date = parseDate(value);
  if (!date) return false;
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
}

function mergeById<T extends { id: string }>(remote: T[], local: T[]): T[] {
  const localIds = new Set(local.map((item) => item.id));
  return [...local, ...remote.filter((item) => !localIds.has(item.id))];
}

async function settle<T>(task: Promise<T>, fallback: T): Promise<{ value: T; ok: boolean }> {
  try {
    return { value: await task, ok: true };
  } catch {
    return { value: fallback, ok: false };
  }
}

/** Load every module of the driver and merge pending local rows. */
export async function loadDriverActivity(conductorId?: string): Promise<DriverActivity> {
  const [field, weighings, typing, fieldLocal, weighingsLocal, typingLocal, requests] = await Promise.all([
    settle(fetchFieldRecords(conductorId), [] as FieldRecord[]),
    settle(fetchWeighings(conductorId), [] as WeighingRecord[]),
    settle(fetchWasteTyping(conductorId), [] as WasteTypingRow[]),
    settle(pendingFieldRecords(), [] as FieldRecord[]),
    settle(pendingWeighings(), [] as WeighingRecord[]),
    settle(pendingWasteTyping(), [] as WasteTypingRow[]),
    settle(loadMySupportRequests(conductorId ?? null), [] as SupportRequest[]),
  ]);

  return {
    fieldRecords: mergeById(field.value, fieldLocal.value),
    weighings: mergeById(weighings.value, weighingsLocal.value),
    typing: mergeById(typing.value, typingLocal.value),
    incidents: requests.value.filter((request) => request.rol === 'conductor'),
    pending: fieldLocal.value.length + weighingsLocal.value.length + typingLocal.value.length,
    incomplete: !field.ok || !weighings.ok || !typing.ok,
  };
}

/** Group the detailed typification rows into the stop that produced them. */
function typingGroups(rows: WasteTypingRow[]): WasteTypingRow[][] {
  const map = new Map<string, WasteTypingRow[]>();
  for (const row of rows) {
    const current = map.get(row.tipificacion_id);
    if (current) current.push(row);
    else map.set(row.tipificacion_id, [row]);
  }
  return Array.from(map.values());
}

function truncate(value: string, limit: number): string {
  const text = value.trim().replace(/\s+/g, ' ');
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function fieldItem(record: FieldRecord): DriverActivityItem {
  const citizen = record.ciudadano_nombre.trim() || 'Ciudadano sin identificar';
  const parts = [`DNI ${record.ciudadano_dni || '—'}`, record.sector];
  if (record.incidencia !== 'normal') parts.push(incidenceLabel(record.incidencia));
  return {
    id: `campo-${record.id}`,
    kind: 'campo',
    at: record.created_at,
    title: `${wasteLabel(record.tipo_residuo)} · ${citizen}`,
    detail: parts.join(' · '),
    kg: record.kg,
    hasKg: true,
  };
}

function weighingItem(record: WeighingRecord): DriverActivityItem {
  const user = [record.usuario_codigo, record.usuario_nombre].filter(Boolean).join(' ');
  return {
    id: `pesaje-${record.id}`,
    kind: 'pesaje',
    at: record.created_at,
    title: `Pesaje · ${record.sector}`,
    detail: [record.ruta_nombre || 'Ruta asignada', user ? `Usuario ${user}` : 'Sin usuario asociado'].join(' · '),
    kg: record.peso_kg,
    hasKg: true,
  };
}

function typingItem(group: WasteTypingRow[]): DriverActivityItem {
  const first = group[0];
  const materials = group.map((row) => materialLabel(row.material));
  const parts = [`${group.length} material(es)`];
  if (first.tipo_registro === 'segregacion') parts.push('Segregación');
  if (first.codigo_segregacion) parts.push(`DNI ${first.codigo_segregacion}`);
  const preview = materials.length > 2 ? `${materials.slice(0, 2).join(', ')}…` : materials.join(', ');
  return {
    id: `tipificacion-${first.tipificacion_id}`,
    kind: 'tipificacion',
    at: group.reduce((latest, row) => (row.created_at > latest ? row.created_at : latest), first.created_at),
    title: `Tipificación · ${first.sector}`,
    detail: `${parts.join(' · ')} — ${preview}`,
    kg: round2(group.reduce((sum, row) => sum + row.kg, 0)),
    hasKg: true,
  };
}

function incidentItem(request: SupportRequest): DriverActivityItem {
  return {
    id: `incidencia-${request.id}`,
    kind: 'incidencia',
    at: request.created_at,
    title: `Incidencia · ${supportCategory(request.categoria).label}`,
    detail: `${supportStatus(request.estado).label} · ${truncate(request.mensaje, 90)}`,
    kg: 0,
    hasKg: false,
  };
}

/**
 * Monthly totals plus the chronological activity log of the selected month.
 * The same citizen counted in campo and segregación is only counted once.
 */
export function summarizeDriverMonth(activity: DriverActivity, reference: Date): {
  summary: DriverMonthSummary; items: DriverActivityItem[];
} {
  const field = activity.fieldRecords.filter((record) => isSameMonth(record.created_at, reference));
  const typing = activity.typing.filter((row) => isSameMonth(row.created_at, reference));
  const weighings = activity.weighings.filter((row) => isSameMonth(row.fecha || row.created_at, reference));
  const incidents = activity.incidents.filter((request) => isSameMonth(request.created_at, reference));

  const groups = typingGroups(typing);
  const fieldKg = round2(field.reduce((sum, record) => sum + record.kg, 0));
  const typingKg = round2(typing.reduce((sum, row) => sum + row.kg, 0));
  const weighingKg = round2(weighings.reduce((sum, row) => sum + row.peso_kg, 0));
  const fieldIncidents = field.filter((record) => record.incidencia !== 'normal').length;

  const citizens = new Set<string>();
  for (const record of field) {
    const dni = record.ciudadano_dni.trim().toUpperCase();
    if (dni) citizens.add(dni);
  }
  for (const row of typing) {
    const code = row.codigo_segregacion.trim().toUpperCase();
    if (code) citizens.add(code);
  }
  for (const row of weighings) {
    const code = row.usuario_codigo.trim().toUpperCase();
    if (code) citizens.add(code);
    else {
      const name = row.usuario_nombre.trim().toLowerCase();
      if (name) citizens.add(`nombre:${name}`);
    }
  }

  const items = [
    ...field.map(fieldItem),
    ...weighings.map(weighingItem),
    ...groups.map(typingItem),
    ...incidents.map(incidentItem),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    summary: {
      kg: round2(fieldKg + typingKg + weighingKg),
      fieldKg,
      typingKg,
      weighingKg,
      records: field.length + groups.length + weighings.length,
      fieldRecords: field.length,
      typingStops: groups.length,
      weighings: weighings.length,
      incidents: fieldIncidents + incidents.length,
      fieldIncidents,
      reportedIncidents: incidents.length,
      citizens: citizens.size,
      pending: activity.pending,
      incomplete: activity.incomplete,
    },
    items,
  };
}

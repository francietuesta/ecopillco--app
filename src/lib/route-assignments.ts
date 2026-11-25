import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ROUTES } from '@/lib/georeferencing';
import { supabase } from '@/lib/supabase';

/* ---------------------------------------------------------------------------
 * Módulo 3 · Gestión de Rutas y Horarios.
 *
 * The assignment is the single source of truth for three screens:
 *  - Admin: creates and edits the weekly programming.
 *  - Driver: reads "Mi ruta y tarea asignada".
 *  - Citizen: reads the public "Cronograma distrital".
 *
 * Supabase is read on first load (the table and view are public for anon), and
 * every write is attempted there too. The local copy always wins so the demo
 * keeps working before the SQL migration is applied or when the desktop admin
 * session has no Supabase JWT.
 * ------------------------------------------------------------------------- */

export type ServiceType = 'general' | 'reciclaje';
export type ShiftId = 'manana' | 'tarde' | 'noche';
export type DayId = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom';

export type RouteAssignment = {
  id: string;
  routeId: string;
  routeName: string;
  truck: string;
  zone: string;
  sector: string;
  service: ServiceType;
  days: DayId[];
  shift: ShiftId;
  startTime: string;
  endTime: string;
  crew: string;
  driverId: string | null;
  driverName: string;
  /** Ayudantes que acompañan al conductor en la cuadrilla. */
  helpers: string[];
  notes: string;
  active: boolean;
  updatedAt: string;
};

/** Form payload: the id is optional because new rows are created from the admin panel. */
export type AssignmentDraft = Omit<RouteAssignment, 'id' | 'routeName' | 'truck' | 'updatedAt'> & { id?: string };

export const DAYS: { id: DayId; short: string; label: string }[] = [
  { id: 'lun', short: 'Lun', label: 'Lunes' },
  { id: 'mar', short: 'Mar', label: 'Martes' },
  { id: 'mie', short: 'Mié', label: 'Miércoles' },
  { id: 'jue', short: 'Jue', label: 'Jueves' },
  { id: 'vie', short: 'Vie', label: 'Viernes' },
  { id: 'sab', short: 'Sáb', label: 'Sábado' },
  { id: 'dom', short: 'Dom', label: 'Domingo' },
];

export const SERVICE_TYPES: { id: ServiceType; label: string; short: string; icon: string; detail: string }[] = [
  { id: 'general', label: 'Recolección general', short: 'General', icon: '🗑️', detail: 'Residuos domiciliarios no aprovechables' },
  { id: 'reciclaje', label: 'Reciclaje / aprovechables', short: 'Reciclaje', icon: '♻️', detail: 'Plástico, papel, cartón, vidrio y metales' },
];

export const SHIFTS: { id: ShiftId; label: string; icon: string; range: string }[] = [
  { id: 'manana', label: 'Mañana', icon: '🌅', range: '06:00–12:00' },
  { id: 'tarde', label: 'Tarde', icon: '🌤️', range: '12:00–18:00' },
  { id: 'noche', label: 'Noche', icon: '🌙', range: '18:00–22:00' },
];

/** Zonas referenciales del distrito de Pillcomarca usadas por los filtros. */
export const ZONES = [
  'Cayhuayna',
  'Pillcomarca centro',
  'Aparicio Pomares',
  'Huayopampa',
  'Vista Alegre',
  'San Luis',
];

const SHIFT_ORDER: Record<ShiftId, number> = { manana: 0, tarde: 1, noche: 2 };
const STORAGE_KEY = 'ecopillco.route-assignments';
const REMOTE_TABLE = 'asignaciones_rutas';

/** Realistic demo programming used until Supabase (or the admin) provides rows. */
export const SEED_ASSIGNMENTS: RouteAssignment[] = [
  {
    id: '11111111-1111-4111-8111-111111111101', routeId: 'ruta-verde',
    routeName: 'Ruta Verde', truck: 'EP-01', zone: 'Cayhuayna',
    sector: 'Cayhuayna · eje Av. Universitaria', service: 'general',
    days: ['lun', 'mie', 'vie'], shift: 'manana', startTime: '07:00', endTime: '09:00',
    crew: 'Cuadrilla municipal A', driverId: null, driverName: 'Luis Quispe',
    helpers: ['Pedro Ñahui', 'Rosa De la Cruz', 'Miguel Soto'],
    notes: 'Recojo domiciliario de residuos generales. Punto de encuentro: losa deportiva de Cayhuayna.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111102', routeId: 'ruta-azul',
    routeName: 'Ruta Azul', truck: 'EP-02', zone: 'Cayhuayna',
    sector: 'Cayhuayna · eje Av. Juan Velasco', service: 'general',
    days: ['mar', 'jue', 'sab'], shift: 'manana', startTime: '09:00', endTime: '11:00',
    crew: 'Cuadrilla municipal B', driverId: null, driverName: 'María Salazar',
    helpers: ['Ana Beltrán', 'Hugo Tapia', 'Sofía Rojas'],
    notes: 'Cobertura de Av. Juan Velasco Alvarado y calles aledañas. Campana previa al paso del camión.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111103', routeId: 'ruta-violeta',
    routeName: 'Ruta Violeta', truck: 'EP-03', zone: 'Pillcomarca centro',
    sector: 'Pillcomarca · eje Av. Túpac Amaru', service: 'general',
    days: ['lun', 'jue', 'sab'], shift: 'tarde', startTime: '14:00', endTime: '16:00',
    crew: 'Cuadrilla municipal C', driverId: null, driverName: 'Jorge Ramos',
    helpers: ['Marco Villalba', 'Elena Cárdenas', 'Raúl Poma'],
    notes: 'Recojo en el casco urbano. Evitar estacionar frente al mercado durante el horario de paso.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111201', routeId: 'ruta-verde',
    routeName: 'Ruta Verde', truck: 'EP-01', zone: 'Aparicio Pomares',
    sector: 'Aparicio Pomares · Jr. Los Álamos', service: 'reciclaje',
    days: ['mar', 'vie'], shift: 'tarde', startTime: '16:00', endTime: '18:00',
    crew: 'Cuadrilla de reciclaje A', driverId: null, driverName: 'Rosa Huamán',
    helpers: ['Nelly Ayala', 'Julio Ccori', 'Marisol Ttito'],
    notes: 'Solo residuos aprovechables limpios y secos: plástico, papel, cartón, vidrio y metales.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111202', routeId: 'ruta-azul',
    routeName: 'Ruta Azul', truck: 'EP-02', zone: 'Huayopampa',
    sector: 'Huayopampa · camino principal', service: 'reciclaje',
    days: ['mie'], shift: 'manana', startTime: '08:00', endTime: '10:00',
    crew: 'Cuadrilla de reciclaje B', driverId: null, driverName: 'Édgar Campos',
    helpers: ['Fanny Ortiz', 'Luis Ponce', 'Carmen Ríos'],
    notes: 'Punto de acopio temporal en la escuela del sector. Entrega tus bolsas verdes al paso de la unidad.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111203', routeId: 'ruta-violeta',
    routeName: 'Ruta Violeta', truck: 'EP-03', zone: 'San Luis',
    sector: 'San Luis · calles del sector', service: 'reciclaje',
    days: ['sab'], shift: 'manana', startTime: '07:00', endTime: '09:00',
    crew: 'Cuadrilla de reciclaje A', driverId: null, driverName: 'Rosa Huamán',
    helpers: ['Nelly Ayala', 'Julio Ccori', 'Marisol Ttito'],
    notes: 'Ruta quincenal de aprovechables. Se suspendió el domingo por feriado distrital.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111301', routeId: 'ruta-verde',
    routeName: 'Ruta Verde', truck: 'EP-01', zone: 'Vista Alegre',
    sector: 'Vista Alegre · calles del sector', service: 'general',
    days: ['dom'], shift: 'manana', startTime: '06:00', endTime: '08:00',
    crew: 'Cuadrilla municipal D', driverId: null, driverName: 'Raúl Espinoza',
    helpers: ['Alberto Yupanqui', 'Yesenia Flores', 'Richard Gutiérrez'],
    notes: 'Turno dominical de refuerzo para residuos generales. Horario sujeto a cambios por campañas.',
    active: true, updatedAt: '2026-11-16T13:00:00.000Z',
  },
];

export function routeMeta(routeId: string) {
  return DEMO_ROUTES.find((route) => route.id === routeId) ?? DEMO_ROUTES[0];
}

export function dayLabel(id: DayId): string {
  return DAYS.find((day) => day.id === id)?.label ?? id;
}

export function daysLabel(days: DayId[]): string {
  if (!days.length) return 'Sin días asignados';
  return days.map(dayLabel).join(' · ');
}

export function serviceLabel(service: ServiceType): string {
  return SERVICE_TYPES.find((item) => item.id === service)?.label ?? service;
}

export function serviceShort(service: ServiceType): string {
  return SERVICE_TYPES.find((item) => item.id === service)?.short ?? service;
}

export function serviceIcon(service: ServiceType): string {
  return SERVICE_TYPES.find((item) => item.id === service)?.icon ?? '🗑️';
}

export function shiftLabel(shift: ShiftId): string {
  return SHIFTS.find((item) => item.id === shift)?.label ?? shift;
}

export function timeRange(assignment: Pick<RouteAssignment, 'startTime' | 'endTime'>): string {
  return `${assignment.startTime}–${assignment.endTime}`;
}

/** Avoids repeating the zone when the detail already starts with it. */
export function locationLabel(assignment: Pick<RouteAssignment, 'zone' | 'sector'>): string {
  const zone = assignment.zone.trim();
  const sector = assignment.sector.trim();
  if (!sector) return zone;
  if (!zone) return sector;
  return sector.toLowerCase().startsWith(zone.toLowerCase()) ? sector : `${zone} · ${sector}`;
}

/** JS week starts on Sunday; the module uses Monday-first labels. */
export function todayDay(): DayId {
  return (['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'] as DayId[])[new Date().getDay()];
}

export function isScheduledDay(assignment: RouteAssignment, day: DayId): boolean {
  return assignment.days.includes(day);
}

export function matchesFilters(
  assignment: RouteAssignment,
  filters: { zone: string; day: string; service: string },
): boolean {
  if (filters.zone !== 'Todas' && assignment.zone !== filters.zone) return false;
  if (filters.service !== 'Todos' && serviceShort(assignment.service) !== filters.service) return false;
  if (filters.day !== 'Todos') {
    const id = DAYS.find((item) => item.short === filters.day)?.id;
    if (!id || !assignment.days.includes(id)) return false;
  }
  return true;
}

export function sortAssignments(list: RouteAssignment[]): RouteAssignment[] {
  return [...list].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    if (a.zone !== b.zone) return a.zone.localeCompare(b.zone);
    if (a.shift !== b.shift) return SHIFT_ORDER[a.shift] - SHIFT_ORDER[b.shift];
    return a.startTime.localeCompare(b.startTime);
  });
}

export function activeAssignments(list: RouteAssignment[]): RouteAssignment[] {
  return list.filter((item) => item.active);
}

/**
 * Pick the assignment shown to a driver: explicit id, then matching name, then a
 * stable demo assignment per account so no driver ever sees an empty screen.
 */
export function resolveDriverAssignment(
  list: RouteAssignment[],
  profileId: string,
  profileName?: string,
): RouteAssignment | null {
  const candidates = activeAssignments(list);
  if (!candidates.length) return null;
  const byId = profileId ? candidates.find((item) => item.driverId === profileId) : undefined;
  if (byId) return byId;
  const name = (profileName || '').trim().toLowerCase();
  if (name) {
    const byName = candidates.find((item) => item.driverName.trim().toLowerCase() === name);
    if (byName) return byName;
  }
  const hash = Array.from(profileId || 'conductor')
    .reduce((total, char) => (total + char.charCodeAt(0)) % candidates.length, 0);
  return candidates[hash];
}

/** Cantidad máxima de ayudantes que acepta el formulario del administrador. */
export const MAX_HELPERS = 6;

/** Nombres de ayudantes limpios y sin duplicados. */
export function cleanHelpers(helpers: string[]): string[] {
  return Array.from(new Set(helpers.map((name) => name.trim()).filter(Boolean))).slice(0, MAX_HELPERS);
}

/** Texto corto con los ayudantes de una cuadrilla. */
export function helpersLabel(assignment: Pick<RouteAssignment, 'helpers'>): string {
  const helpers = cleanHelpers(assignment.helpers || []);
  return helpers.length ? helpers.join(', ') : 'Sin ayudantes registrados';
}

/** Fresh draft for the admin form. */
export function emptyDraft(): AssignmentDraft {
  const meta = DEMO_ROUTES[0];
  return {
    routeId: meta.id,
    zone: ZONES[0],
    sector: `${ZONES[0]} · ${meta.streets}`,
    service: 'general',
    days: ['lun'],
    shift: 'manana',
    startTime: '07:00',
    endTime: '09:00',
    crew: '',
    driverId: null,
    driverName: '',
    helpers: ['', '', ''],
    notes: '',
    active: true,
  };
}

export function draftFrom(assignment: RouteAssignment): AssignmentDraft {
  // Siempre mostramos tres casillas de ayudante para mantener el formulario igual
  // que al crear una cuadrilla nueva.
  const helpers = cleanHelpers(assignment.helpers || []);
  while (helpers.length < 3) helpers.push('');
  return {
    id: assignment.id,
    routeId: assignment.routeId,
    zone: assignment.zone,
    sector: assignment.sector,
    service: assignment.service,
    days: [...assignment.days],
    shift: assignment.shift,
    startTime: assignment.startTime,
    endTime: assignment.endTime,
    crew: assignment.crew,
    driverId: assignment.driverId,
    driverName: assignment.driverName,
    helpers,
    notes: assignment.notes,
    active: assignment.active,
  };
}

/* ------------------------------- Validation ------------------------------- */

export function validateDraft(draft: AssignmentDraft): string | null {
  if (!draft.days.length) return 'Selecciona al menos un día de recojo.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.endTime)) {
    return 'Escribe las horas en formato HH:MM, por ejemplo 07:30.';
  }
  if (draft.endTime <= draft.startTime) return 'La hora de fin debe ser posterior a la hora de inicio.';
  if (!draft.zone.trim()) return 'Selecciona la zona o sector de Pillcomarca.';
  if (!draft.sector.trim()) return 'Describe la zona o calle de referencia.';
  if (!draft.driverName.trim()) return 'Escribe el nombre del conductor responsable.';
  if (cleanHelpers(draft.helpers).length > MAX_HELPERS) return `Puedes registrar hasta ${MAX_HELPERS} ayudantes.`;
  return null;
}

/* ------------------------------- Normalizers ------------------------------ */

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeTime(value: unknown, fallback: string): string {
  const text = String(value || '');
  const match = /^(\d{1,2}):(\d{2})/.exec(text);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function normalizeDays(value: unknown): DayId[] {
  const source = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const valid = DAYS.map((day) => day.id);
  const days = source.filter((day): day is DayId => valid.includes(day as DayId));
  return Array.from(new Set(days));
}

function normalizeService(value: unknown): ServiceType {
  return value === 'reciclaje' ? 'reciclaje' : 'general';
}

function normalizeShift(value: unknown): ShiftId {
  return value === 'tarde' || value === 'noche' ? value : 'manana';
}

function normalizeHelpers(value: unknown): string[] {
  const source = Array.isArray(value)
    ? value
    : typeof value === 'string' ? value.split(',') : [];
  return cleanHelpers(source.map((item) => String(item ?? '')));
}

function normalizeAssignment(row: Record<string, unknown>): RouteAssignment {
  const routeId = String(row.ruta_id ?? row.routeId ?? DEMO_ROUTES[0].id);
  const meta = routeMeta(routeId);
  return {
    id: String(row.id || localId()),
    routeId,
    routeName: String(row.ruta_nombre ?? row.routeName ?? meta.name),
    truck: String(row.camion ?? row.truck ?? meta.truck),
    zone: String(row.zona ?? row.zone ?? ZONES[0]),
    sector: String(row.sector ?? ''),
    service: normalizeService(row.servicio ?? row.service),
    days: normalizeDays(row.dias ?? row.days),
    shift: normalizeShift(row.turno ?? row.shift),
    startTime: normalizeTime(row.hora_inicio ?? row.startTime, '07:00'),
    endTime: normalizeTime(row.hora_fin ?? row.endTime, '09:00'),
    crew: String(row.cuadrilla ?? row.crew ?? ''),
    driverId: typeof row.conductor_id === 'string' && row.conductor_id ? row.conductor_id : null,
    driverName: String(row.conductor_nombre ?? row.driverName ?? ''),
    helpers: normalizeHelpers(row.ayudantes ?? row.helpers),
    notes: String(row.notas ?? row.notes ?? ''),
    active: row.activa === undefined && row.active === undefined ? true : Boolean(row.activa ?? row.active),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
  };
}

function toRow(assignment: RouteAssignment) {
  return {
    id: assignment.id,
    ruta_id: assignment.routeId,
    ruta_nombre: assignment.routeName,
    zona: assignment.zone,
    sector: assignment.sector,
    servicio: assignment.service,
    dias: assignment.days,
    turno: assignment.shift,
    hora_inicio: `${assignment.startTime}:00`,
    hora_fin: `${assignment.endTime}:00`,
    cuadrilla: assignment.crew,
    conductor_id: assignment.driverId,
    conductor_nombre: assignment.driverName,
    ayudantes: assignment.helpers,
    notas: assignment.notes,
    activa: assignment.active,
    updated_at: assignment.updatedAt,
  };
}

/* ------------------------------- Persistence ------------------------------ */

async function readLocal(): Promise<RouteAssignment[] | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeAssignment(row))
      .slice(0, 200);
  } catch {
    return null;
  }
}

async function writeLocal(list: RouteAssignment[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 200)));
}

/** Public read: the anon key can read the table, so citizens see the same programming. */
export async function fetchRemoteAssignments(): Promise<RouteAssignment[] | null> {
  try {
    const { data, error } = await supabase
      .from(REMOTE_TABLE)
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error || !data) return null;
    return data.map((row) => normalizeAssignment(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

export type AssignmentSource = 'supabase' | 'local' | 'demo';

/**
 * Local copy first (keeps admin edits visible offline), then Supabase on first
 * run, then the realistic demo programming.
 */
export async function loadAssignments(): Promise<{ assignments: RouteAssignment[]; source: AssignmentSource }> {
  const local = await readLocal();
  if (local) return { assignments: sortAssignments(local), source: 'local' };

  const remote = await fetchRemoteAssignments();
  if (remote && remote.length) {
    const sorted = sortAssignments(remote);
    await writeLocal(sorted).catch(() => undefined);
    return { assignments: sorted, source: 'supabase' };
  }

  const seeded = sortAssignments(SEED_ASSIGNMENTS);
  await writeLocal(seeded).catch(() => undefined);
  return { assignments: seeded, source: 'demo' };
}

export async function saveAssignment(draft: AssignmentDraft): Promise<{ assignment: RouteAssignment; synced: boolean }> {
  const meta = routeMeta(draft.routeId);
  const assignment: RouteAssignment = {
    ...draft,
    id: draft.id || localId(),
    routeName: meta.name,
    truck: meta.truck,
    driverName: draft.driverName.trim(),
    helpers: cleanHelpers(draft.helpers),
    updatedAt: new Date().toISOString(),
  };
  const local = (await readLocal()) ?? SEED_ASSIGNMENTS;
  await writeLocal([assignment, ...local.filter((item) => item.id !== assignment.id)]);

  const { error } = await supabase
    .from(REMOTE_TABLE)
    .upsert(toRow(assignment), { onConflict: 'id' });
  return { assignment, synced: !error };
}

export async function deleteAssignment(id: string): Promise<{ synced: boolean }> {
  const local = (await readLocal()) ?? [];
  await writeLocal(local.filter((item) => item.id !== id));
  const { error } = await supabase.from(REMOTE_TABLE).delete().eq('id', id);
  return { synced: !error };
}

/** Drivers of the demo programming, used as suggestions in the admin form. */
export function knownDrivers(list: RouteAssignment[]): string[] {
  return Array.from(new Set(list.map((item) => item.driverName.trim()).filter(Boolean)));
}

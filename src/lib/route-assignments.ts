import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEMO_ROUTES, routeLength, type Coordinate, type DemoRoute } from '@/lib/georeferencing';
import { REAL_ROUTES, normalizeRouteId, normalizeRouteName } from '@/lib/route-catalog';
import { normalizeRoutePoints, toGeoJSON } from '@/lib/route-geometry';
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

export type ServiceType = 'general' | 'segregacion';
export type ShiftId = 'manana' | 'tarde';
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
  /** Trazo dibujado por el administrador; vacío en las asignaciones antiguas. */
  geometry: Coordinate[];
  /** Calles principales y distancia detectadas por geocodificación inversa. */
  routeSummary: string;
  distanceMeters: number | null;
};

/** Form payload: the id is optional because new rows are created from the admin panel. */
export type AssignmentDraft = Omit<RouteAssignment, 'id' | 'updatedAt'> & { id?: string };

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
  { id: 'general', label: 'Camión recolector', short: 'Camión recolector', icon: '🚛', detail: 'Residuos domiciliarios no aprovechables' },
  { id: 'segregacion', label: 'Segregación en origen', short: 'Segregación', icon: '♻️', detail: 'Residuos segregados en la fuente para su recolección selectiva' },
];

export const SHIFTS: { id: ShiftId; label: string; icon: string; range: string }[] = [
  { id: 'manana', label: 'Mañana', icon: '🌅', range: '06:00–12:00' },
  { id: 'tarde', label: 'Tarde', icon: '🌤️', range: '12:00–18:00' },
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

const SHIFT_ORDER: Record<ShiftId, number> = { manana: 0, tarde: 1 };
const STORAGE_KEY = 'ecopillco.route-assignments';
const REMOTE_TABLE = 'asignaciones_rutas';

/** Programación inicial: las seis rutas numeradas, sin conductor ni unidad. */
const SEED_ROWS: Omit<RouteAssignment, 'geometry' | 'routeSummary' | 'distanceMeters'>[] = REAL_ROUTES.map(
  (route, index): Omit<RouteAssignment, 'geometry' | 'routeSummary' | 'distanceMeters'> => ({
    id: `33333333-3333-4333-8333-3333333333${String(index + 1).padStart(2, '0')}`,
    routeId: route.id,
    routeName: route.code,
    truck: '',
    zone: route.zone,
    sector: route.sector,
    service: route.service,
    days: [route.day],
    shift: 'manana',
    startTime: route.startTime,
    endTime: route.endTime,
    crew: `Cuadrilla ${route.code}`,
    driverId: null,
    driverName: '',
    helpers: [],
    notes: route.notes,
    active: true,
    updatedAt: '2026-11-26T13:00:00.000Z',
  }),
);

/** Filas de demostración por color de versiones anteriores; ya no se muestran. */
const LEGACY_DEMO_ID = /^11111111-/;

export const SEED_ASSIGNMENTS: RouteAssignment[] = SEED_ROWS.map((item) => ({
  ...item, geometry: [], routeSummary: '', distanceMeters: null,
}));

export function routeMeta(routeId: string) {
  const normalized = normalizeRouteId(routeId);
  const found = DEMO_ROUTES.find((route) => route.id === normalized);
  if (found) return found;
  // Ruta nueva creada desde el panel: color estable derivado de su id.
  const colors = ['#0F62D6', '#F28A1E', '#0E7490', '#7C3AED', '#16A34A', '#DC2626', '#DB2777', '#0891B2', '#65A30D', '#EA580C'];
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  return {
    id: normalized,
    name: normalized,
    sector: '',
    color: colors[hash % colors.length],
    truck: '',
    service: 'segregacion' as const,
    streets: '',
    schedule: '',
    days: '',
    points: [],
    geofence: [],
    referenceStop: DEMO_ROUTES[0].referenceStop,
  };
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

/**
 * Fresh draft for the admin form: arranca con la primera ruta real.
 *
 * La calle/referencia y las notas se dejan vacías a propósito: son datos que el
 * administrador escribe al crear la cuadrilla. Antes se copiaban del catálogo y
 * aparecía una dirección por defecto sin haber marcado nada en el mapa.
 */
export function emptyDraft(): AssignmentDraft {
  const route = REAL_ROUTES[0];
  return {
    routeId: route.id,
    routeName: route.code,
    truck: '',
    zone: route.zone,
    sector: '',
    service: route.service,
    days: [route.day],
    shift: 'manana',
    startTime: route.startTime,
    endTime: route.endTime,
    crew: '',
    driverId: null,
    driverName: '',
    helpers: ['', '', ''],
    notes: '',
    active: true,
    geometry: [],
    routeSummary: '',
    distanceMeters: null,
  };
}

export function draftFrom(assignment: RouteAssignment): AssignmentDraft {
  // Siempre mostramos tres casillas de ayudante para mantener el formulario igual
  // que al crear una cuadrilla nueva.
  const helpers = cleanHelpers(assignment.helpers || []);
  while (helpers.length < 3) helpers.push('');
  // Si la asignación conserva el tramo recto antiguo, el editor abre con el
  // recorrido real de la ruta para que el administrador pueda ajustarlo.
  const canonical = DEMO_ROUTES.find((route) => route.id === assignment.routeId);
  const geometry = assignment.geometry.length >= 8 ? assignment.geometry : canonical?.points ?? assignment.geometry;
  return {
    id: assignment.id,
    routeId: assignment.routeId,
    routeName: assignment.routeName,
    truck: assignment.truck,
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
    geometry: geometry.map((point) => ({ ...point })),
    routeSummary: assignment.routeSummary,
    distanceMeters: assignment.distanceMeters,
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
  if (!draft.routeName.trim()) return 'Escribe el nombre de la ruta.';
  if (draft.geometry.length === 1) return 'El trazo de la ruta necesita al menos dos puntos.';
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
  // Los datos anteriores usaban 'reciclaje'; ahora ese servicio es 'segregacion'.
  if (value === 'segregacion' || value === 'reciclaje') return 'segregacion';
  return 'general';
}

function normalizeShift(value: unknown): ShiftId {
  // El turno de noche se retiró de la programación; los registros históricos
  // se muestran como turno de tarde.
  return value === 'tarde' || value === 'noche' ? 'tarde' : 'manana';
}

function normalizeHelpers(value: unknown): string[] {
  const source = Array.isArray(value)
    ? value
    : typeof value === 'string' ? value.split(',') : [];
  return cleanHelpers(source.map((item) => String(item ?? '')));
}

function normalizeAssignment(row: Record<string, unknown>): RouteAssignment {
  const rawName = String(row.ruta_nombre ?? row.routeName ?? '');
  const routeId = normalizeRouteId(String(row.ruta_id ?? row.routeId ?? DEMO_ROUTES[0].id), rawName);
  const meta = routeMeta(routeId);
  const geometry = normalizeRoutePoints(row.recorrido ?? row.geometry);
  const storedDistance = Number(row.distancia_m ?? row.distanceMeters);
  return {
    id: String(row.id || localId()),
    routeId,
    routeName: normalizeRouteName(rawName, routeId) || meta.name,
    truck: String(row.camion ?? row.truck ?? ''),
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
    geometry,
    routeSummary: String(row.resumen_ruta ?? row.routeSummary ?? ''),
    distanceMeters: Number.isFinite(storedDistance) && storedDistance > 0
      ? Math.round(storedDistance)
      : geometry.length > 1 ? Math.round(routeLength(geometry)) : null,
  };
}

function toRow(assignment: RouteAssignment) {
  return {
    id: assignment.id,
    ruta_id: assignment.routeId,
    ruta_nombre: assignment.routeName,
    camion: assignment.truck,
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
    recorrido: assignment.geometry.length > 1 ? toGeoJSON(assignment.geometry) : null,
    resumen_ruta: assignment.routeSummary,
    distancia_m: assignment.distanceMeters,
  };
}

/* ------------------------------- Persistence ------------------------------ */

async function readLocal(): Promise<RouteAssignment[] | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const rows = parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeAssignment(row))
      .slice(0, 300);
    // Las programaciones de demostración por color de versiones anteriores se
    // descartan para que solo queden las rutas numeradas.
    const kept = rows.filter((row) => !LEGACY_DEMO_ID.test(row.id));
    if (rows.length && !kept.length) return null;
    return kept.slice(0, 200);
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
    return data
      .map((row) => normalizeAssignment(row as Record<string, unknown>))
      .filter((item) => !LEGACY_DEMO_ID.test(item.id));
  } catch {
    return null;
  }
}

export type AssignmentSource = 'supabase' | 'local' | 'demo';

/**
 * Une la copia local con Supabase: las filas remotas llegan a cualquier
 * dispositivo (por ejemplo el trazo diseñado por el administrador), pero una
 * edición local más reciente que aún no se pudo sincronizar no se pierde.
 */
export async function loadAssignments(): Promise<{ assignments: RouteAssignment[]; source: AssignmentSource }> {
  const local = await readLocal();
  const remote = await fetchRemoteAssignments();

  if (remote && remote.length) {
    const remoteById = new Map(remote.map((item) => [item.id, item]));
    const localOnlyOrNewer = (local || []).filter((item) => {
      const match = remoteById.get(item.id);
      if (!match) return true;
      return new Date(item.updatedAt).getTime() > new Date(match.updatedAt).getTime();
    });
    const merged = sortAssignments([
      ...localOnlyOrNewer,
      ...remote.filter((item) => !localOnlyOrNewer.some((kept) => kept.id === item.id)),
    ]);
    await writeLocal(merged).catch(() => undefined);
    return { assignments: merged, source: 'supabase' };
  }

  if (local) return { assignments: sortAssignments(local), source: 'local' };

  const seeded = sortAssignments(SEED_ASSIGNMENTS);
  await writeLocal(seeded).catch(() => undefined);
  return { assignments: seeded, source: 'demo' };
}

export async function saveAssignment(draft: AssignmentDraft): Promise<{ assignment: RouteAssignment; synced: boolean }> {
  const meta = routeMeta(draft.routeId);
  const geometry = draft.geometry.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  const assignment: RouteAssignment = {
    ...draft,
    id: draft.id || localId(),
    routeName: draft.routeName.trim() || meta.name,
    truck: draft.truck.trim(),
    driverName: draft.driverName.trim(),
    helpers: cleanHelpers(draft.helpers),
    geometry,
    distanceMeters: geometry.length > 1 ? Math.round(routeLength(geometry)) : null,
    updatedAt: new Date().toISOString(),
  };
  const local = (await readLocal()) ?? SEED_ASSIGNMENTS;
  await writeLocal([assignment, ...local.filter((item) => item.id !== assignment.id)]);

  const { error } = await supabase
    .from(REMOTE_TABLE)
    .upsert(toRow(assignment), { onConflict: 'id' });

  // El trazo dibujado también actualiza la geocerca del backend. Si la tabla
  // aún no existe (migración pendiente), el guardado de la programación sigue
  // funcionando igual.
  if (!error && geometry.length > 1) {
    try {
      await supabase.from('geocercas_rutas').upsert({
        ruta_id: assignment.routeId,
        nombre: assignment.routeName,
        // El trazo nuevo reemplaza cualquier polígono anterior: la fuente de
        // verdad pasa a ser el corredor dibujado por el administrador.
        poligono: null,
        linea: toGeoJSON(geometry),
        buffer_m: 120,
        activa: true,
      }, { onConflict: 'ruta_id' });
    } catch {
      // Sin migración o sin permisos: la programación ya quedó guardada.
    }
  }

  return { assignment, synced: !error };
}

export async function deleteAssignment(id: string): Promise<{ synced: boolean }> {
  const local = (await readLocal()) ?? [];
  await writeLocal(local.filter((item) => item.id !== id));
  const { error } = await supabase.from(REMOTE_TABLE).delete().eq('id', id);
  return { synced: !error };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];

/** Siguiente identificador libre `ruta-N` (catálogo + programación existente). */
export function nextRouteId(assignments: Pick<RouteAssignment, 'routeId'>[] = []): string {
  let max = 0;
  for (const id of [...REAL_ROUTES.map((route) => route.id), ...assignments.map((item) => item.routeId)]) {
    const match = /^ruta-(\d+)$/i.exec(id || '');
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `ruta-${max + 1}`;
}

/** Nombre sugerido para una ruta nueva a partir de su id (`ruta-7` -> RUTA VII). */
export function nextRouteName(routeId: string): string {
  const number = Number(/^ruta-(\d+)$/i.exec(routeId)?.[1] ?? 0);
  if (!number) return 'NUEVA RUTA';
  return `RUTA ${ROMAN[number - 1] ?? number}`;
}

/** Borrador para crear una ruta nueva con su propio id. */
export function emptyRouteDraft(assignments: Pick<RouteAssignment, 'routeId'>[] = []): AssignmentDraft {
  const routeId = nextRouteId(assignments);
  return {
    ...emptyDraft(),
    routeId,
    routeName: nextRouteName(routeId),
    sector: '',
  };
}

/**
 * Elimina una ruta completa: todas sus cuadrillas, su geocerca, libera los GPS
 * asignados y quita su última posición publicada.
 */
export async function deleteRoute(routeId: string): Promise<{ synced: boolean }> {
  const local = (await readLocal()) ?? [];
  await writeLocal(local.filter((item) => item.routeId !== routeId));
  let synced = true;
  try {
    const { error } = await supabase.from(REMOTE_TABLE).delete().eq('ruta_id', routeId);
    if (error) synced = false;
  } catch {
    synced = false;
  }
  try { await supabase.from('geocercas_rutas').delete().eq('ruta_id', routeId); } catch { /* sin migración */ }
  try { await supabase.from('dispositivos_gps').update({ ruta_id: null }).eq('ruta_id', routeId); } catch { /* sin permisos */ }
  try { await supabase.from('posiciones_flota').delete().eq('ruta_id', routeId); } catch { /* sin permisos */ }
  return { synced };
}

/** Drivers of the demo programming, used as suggestions in the admin form. */
export function knownDrivers(list: RouteAssignment[]): string[] {
  return Array.from(new Set(list.map((item) => item.driverName.trim()).filter(Boolean)));
}

/**
 * Ruta visual del trazo guardado. Si la asignación aún no tiene geometría o
 * conserva el tramo recto de versiones anteriores (muy pocos puntos), se usa el
 * recorrido real de la ruta del catálogo para que el mapa nunca muestre una
 * línea recta.
 */
export function assignmentRoute(assignment: RouteAssignment): DemoRoute | null {
  const canonical = DEMO_ROUTES.find((route) => route.id === assignment.routeId);
  const stored = assignment.geometry;
  const points = stored.length >= 8 ? stored : canonical?.points ?? stored;
  if (points.length < 2) return null;
  const meta = routeMeta(assignment.routeId);
  return {
    id: `trazo-${assignment.id}`,
    name: `${assignment.routeName} · trazo diseñado`,
    sector: assignment.zone,
    service: assignment.service,
    color: meta.color,
    truck: assignment.truck,
    streets: assignment.routeSummary,
    schedule: `${assignment.startTime}–${assignment.endTime}`,
    days: daysLabel(assignment.days),
    points,
    geofence: [],
    referenceStop: points[Math.floor(points.length / 2)],
  };
}

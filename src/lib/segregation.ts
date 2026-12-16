import AsyncStorage from '@react-native-async-storage/async-storage';
import { PADRON_HOUSES } from '@/constants/padron-houses';
import { isCoordinate, nearestRouteForCoordinate, type Coordinate } from '@/lib/georeferencing';
import { normalizeRouteId } from '@/lib/route-catalog';
import { supabase } from '@/lib/supabase';
import {
  DNI_PATTERN, isScannableSegregationEntry, normalizeDni, normalizeSegregationCode,
  SEGREGATION_CODE_PREFIX,
} from '@/lib/segregation-code';
import type { ImportedPerson } from '@/lib/segregation-import';

export * from '@/lib/segregation-code';

/**
 * Módulo de segregación en origen.
 *
 * La identidad del vecino es su **DNI**: el padrón general 2026 se carga con la
 * app y el conductor escanea el QR del DNI (o escribe los 8 dígitos) durante la
 * tipificación. Solo los vecinos presentes y activos en el padrón pueden
 * registrarse. Los códigos `ECO-SEG-0000` de versiones anteriores siguen siendo
 * válidos para no perder entregas ya registradas.
 *
 * El padrón oficial NO viaja en el bundle: contiene DNI, nombres y domicilios
 * reales. Vive únicamente en Supabase (`codigos_segregacion`) y se lee con RLS
 * según el rol. Encima se aplican los cambios locales del administrador
 * (altas, bajas, reubicaciones) guardados en este dispositivo.
 */

export type SegregationCode = {
  /** DNI de 8 dígitos o, en registros antiguos, un código ECO-SEG-0000. */
  codigo: string;
  /** DNI de 8 dígitos cuando se conoce. */
  dni?: string;
  sector: string;
  titular: string;
  direccion?: string;
  codigoVivienda?: string;
  zona?: string;
  activo: boolean;
  /** Ruta de segregación que recoge en la casa; si falta se deduce del punto. */
  routeId?: string;
  latitude?: number;
  longitude?: number;
  /** Procedencia del registro para distinguir el padrón de las altas manuales. */
  origen?: 'padron' | 'manual' | 'demo';
  /** Datos completos del padrón general 2026. */
  habitantes?: number;
  celular?: string;
  correo?: string;
  tipoResiduos?: string;
  tipoEstablecimiento?: string;
  participoAntes?: boolean;
  /** DNI tal como figura en el padrón cuando no es válido o está repetido. */
  dniDeclarado?: string;
  numeroPadron?: number;
};

export type SegregationCatalog = {
  codes: SegregationCode[];
  source: EnSegregationSource;
};

export type EnSegregationSource = 'supabase' | 'local' | 'padron';

const TABLE = 'codigos_segregacion';
const OVERLAY_KEY = 'ecopillco:padron-segregacion:overlay:v2';

/** Códigos de demostración de versiones anteriores (compatibilidad). */
export const DEMO_SEGREGATION_CODES: SegregationCode[] = [
  { codigo: 'ECO-SEG-0001', sector: 'Calle San Andrés · Av. Juan Velasco Alvarado', titular: 'Familia Quispe', activo: true, routeId: 'ruta-1', latitude: -9.95935, longitude: -76.2474, origen: 'demo' },
  { codigo: 'ECO-SEG-0002', sector: 'Calle San Andrés · Av. Juan Velasco Alvarado', titular: 'Familia Rojas', activo: true, routeId: 'ruta-1', latitude: -9.9633, longitude: -76.2461, origen: 'demo' },
  { codigo: 'ECO-SEG-0003', sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón', titular: 'Familia Ramos', activo: true, routeId: 'ruta-2', latitude: -9.96062, longitude: -76.2472, origen: 'demo' },
  { codigo: 'ECO-SEG-0004', sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón', titular: 'Familia Vega', activo: true, routeId: 'ruta-2', latitude: -9.96004, longitude: -76.24375, origen: 'demo' },
  { codigo: 'ECO-SEG-0005', sector: 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado', titular: 'Familia Flores', activo: true, routeId: 'ruta-3', latitude: -9.96059, longitude: -76.24203, origen: 'demo' },
  { codigo: 'ECO-SEG-0006', sector: 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado', titular: 'Familia Chávez', activo: true, routeId: 'ruta-3', latitude: -9.96358, longitude: -76.24061, origen: 'demo' },
  { codigo: 'ECO-SEG-0007', sector: 'Calle Juan Velasco Alvarado · Av. Universitaria', titular: 'Familia Torres', activo: true, routeId: 'ruta-4', latitude: -9.9594, longitude: -76.2466, origen: 'demo' },
  { codigo: 'ECO-SEG-0008', sector: 'Calle Juan Velasco Alvarado · Av. Universitaria', titular: 'Familia Mendoza', activo: true, routeId: 'ruta-4', latitude: -9.9633, longitude: -76.24489, origen: 'demo' },
  { codigo: 'ECO-SEG-0009', sector: 'Av. Juan Velasco Alvarado · Calle Puente Piedra', titular: 'Familia Salazar', activo: true, routeId: 'ruta-5', latitude: -9.96142, longitude: -76.2472, origen: 'demo' },
  { codigo: 'ECO-SEG-0010', sector: 'Av. Juan Velasco Alvarado · Calle Puente Piedra', titular: 'Familia Huamán', activo: true, routeId: 'ruta-5', latitude: -9.96084, longitude: -76.24375, origen: 'demo' },
  { codigo: 'ECO-SEG-0011', sector: 'Jr. Villa Hermosa · Av. Campo Verde', titular: 'Familia Espinoza', activo: true, routeId: 'ruta-6', latitude: -9.95979, longitude: -76.24203, origen: 'demo' },
  { codigo: 'ECO-SEG-0012', sector: 'Jr. Villa Hermosa · Av. Campo Verde', titular: 'Familia Paredes', activo: true, routeId: 'ruta-6', latitude: -9.96278, longitude: -76.24061, origen: 'demo' },
];

/**
 * El padrón ya no se empaqueta con la app: se descarga de `codigos_segregacion`
 * con RLS. Se conserva el nombre como arreglo vacío para que ninguna pantalla
 * dependa de datos personales incluidos en el bundle.
 */
export const PADRON_SEGREGATION_CODES: SegregationCode[] = [];

/** Claves con las que se identifica un vecino (DNI o código antiguo). */
function entryKeys(entry: SegregationCode): string[] {
  const keys = [entry.codigo];
  if (entry.dni && entry.dni !== entry.codigo) keys.push(entry.dni);
  return keys;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function optionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined || value === '') return undefined;
  const text = String(value).trim().toLowerCase();
  if (!text) return undefined;
  if (text.startsWith('s')) return true;
  if (text.startsWith('n')) return false;
  return undefined;
}

function normalizeEntry(row: Record<string, unknown>): SegregationCode | null {
  const rawDni = normalizeDni(String(row.dni ?? row.DNI ?? ''));
  const rawCode = String(row.codigo ?? row.code ?? '').trim();
  const codigo = rawDni || normalizeSegregationCode(rawCode);
  if (!codigo) return null;
  const rawLatitude = row.latitud ?? row.latitude;
  const rawLongitude = row.longitud ?? row.longitude;
  const coordinate = { latitude: Number(rawLatitude), longitude: Number(rawLongitude) };
  const hasCoordinate = rawLatitude != null && rawLatitude !== '' && rawLongitude != null && rawLongitude !== ''
    && isCoordinate(coordinate);
  const rawRouteId = String(row.ruta_id ?? row.routeId ?? '').trim();
  const codigoVivienda = String(row.codigo_vivienda ?? row.codigoVivienda ?? '').trim();
  const direccion = String(row.direccion ?? row.sector ?? '').trim();
  const habitantes = optionalNumber(row.habitantes);
  const numeroPadron = optionalNumber(row.numero_padron ?? row.numeroPadron);
  const celular = String(row.celular ?? '').trim();
  const correo = String(row.correo ?? row.email ?? '').trim();
  const tipoResiduos = String(row.tipo_residuos ?? row.tipoResiduos ?? '').trim();
  const tipoEstablecimiento = String(row.tipo_establecimiento ?? row.tipoEstablecimiento ?? '').trim();
  const dniDeclarado = String(row.dni_declarado ?? row.dniDeclarado ?? '').trim();
  const participoAntes = optionalBoolean(row.participo_antes ?? row.participoAntes);
  return {
    codigo,
    ...(rawDni ? { dni: rawDni } : {}),
    sector: direccion || 'Pillcomarca',
    titular: String(row.titular || row.nombre || ''),
    activo: row.activo === undefined ? true : Boolean(row.activo),
    ...(direccion ? { direccion } : {}),
    ...(codigoVivienda ? { codigoVivienda } : {}),
    ...(row.zona != null && String(row.zona).trim() ? { zona: String(row.zona).trim() } : {}),
    ...(hasCoordinate ? { latitude: coordinate.latitude, longitude: coordinate.longitude } : {}),
    ...(rawRouteId ? { routeId: normalizeRouteId(rawRouteId) } : {}),
    ...(habitantes !== undefined ? { habitantes } : {}),
    ...(celular ? { celular } : {}),
    ...(correo ? { correo } : {}),
    ...(tipoResiduos ? { tipoResiduos } : {}),
    ...(tipoEstablecimiento ? { tipoEstablecimiento } : {}),
    ...(participoAntes !== undefined ? { participoAntes } : {}),
    ...(dniDeclarado ? { dniDeclarado } : {}),
    ...(numeroPadron !== undefined ? { numeroPadron } : {}),
    origen: 'manual' as const,
  };
}

/** Punto de la casa empadronada, si el padrón ya la ubicó en el mapa. */
export function segregationCodeCoordinate(code: SegregationCode): Coordinate | null {
  const coordinate = { latitude: Number(code.latitude), longitude: Number(code.longitude) };
  return code.latitude != null && code.longitude != null && isCoordinate(coordinate) ? coordinate : null;
}

/** Ruta que recoge en la casa: la asignada al empadronarla o la más cercana a su punto. */
export function segregationCodeRoute(code: SegregationCode): string | null {
  const explicit = code.routeId ? normalizeRouteId(code.routeId) : '';
  if (explicit) return explicit;
  const coordinate = segregationCodeCoordinate(code);
  return coordinate ? nearestRouteForCoordinate(coordinate).id : null;
}

export type PadronHouseMatch = {
  codigoVivienda: string;
  zona?: string;
  routeId?: string;
  coordinate: Coordinate;
};

/**
 * Busca una casa conocida del padrón por su código de vivienda. Sirve para
 * ubicar automáticamente (ruta, zona y punto) a un vecino agregado a mano o
 * importado desde Excel cuando su código coincide con el catálogo de casas.
 */
export function findPadronHouseByCode(code: string | null | undefined): PadronHouseMatch | null {
  const normalized = String(code ?? '').toUpperCase().replace(/\s+/g, '');
  if (!normalized) return null;
  const match = PADRON_HOUSES.find(([houseCode]) => houseCode.toUpperCase().replace(/\s+/g, '') === normalized);
  if (!match) return null;
  const [codigoVivienda, zona, routeId, latitude, longitude] = match;
  const coordinate = { latitude, longitude };
  if (!isCoordinate(coordinate)) return null;
  return {
    codigoVivienda,
    ...(zona ? { zona } : {}),
    ...(routeId ? { routeId } : {}),
    coordinate,
  };
}

/* ------------------------- Cambios locales (overlay) ------------------------ */

/**
 * Los cambios del administrador se guardan como una capa sobre el padrón
 * oficial. Así una actualización de la app nunca borra las altas manuales.
 */
type SegregationOverlay = {
  added: SegregationCode[];
  updated: SegregationCode[];
  removed: string[];
};

const EMPTY_OVERLAY: SegregationOverlay = { added: [], updated: [], removed: [] };

function normalizeOverlayEntry(value: unknown): SegregationCode | null {
  if (!value || typeof value !== 'object') return null;
  return normalizeEntry(value as Record<string, unknown>);
}

async function readOverlay(): Promise<SegregationOverlay> {
  try {
    const raw = await AsyncStorage.getItem(OVERLAY_KEY);
    if (!raw) return { ...EMPTY_OVERLAY };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_OVERLAY };
    const record = parsed as Record<string, unknown>;
    const list = (value: unknown): SegregationCode[] => Array.isArray(value)
      ? value.map(normalizeOverlayEntry).filter((item): item is SegregationCode => !!item)
      : [];
    return {
      added: list(record.added),
      updated: list(record.updated),
      removed: Array.isArray(record.removed)
        ? record.removed.filter((item): item is string => typeof item === 'string')
        : [],
    };
  } catch {
    return { ...EMPTY_OVERLAY };
  }
}

async function writeOverlay(overlay: SegregationOverlay): Promise<void> {
  await AsyncStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay));
}

function keyOf(entry: SegregationCode): string {
  return entry.dni || entry.codigo;
}

function sortCodes(codes: SegregationCode[]): SegregationCode[] {
  return [...codes].sort((a, b) => {
    const route = (a.routeId || 'z').localeCompare(b.routeId || 'z');
    if (route !== 0) return route;
    return (a.titular || '').localeCompare(b.titular || '', 'es');
  });
}

function mergeEntries(base: SegregationCode[], extra: SegregationCode[]): SegregationCode[] {
  const map = new Map<string, SegregationCode>();
  for (const entry of base) map.set(keyOf(entry), entry);
  for (const entry of extra) {
    const key = keyOf(entry);
    const previous = map.get(key);
    map.set(key, previous ? { ...previous, ...entry } : entry);
  }
  return Array.from(map.values());
}

function applyOverlay(base: SegregationCode[], overlay: SegregationOverlay): SegregationCode[] {
  const map = new Map<string, SegregationCode>();
  for (const entry of base) map.set(keyOf(entry), entry);
  for (const entry of overlay.updated) {
    const key = keyOf(entry);
    const previous = map.get(key);
    map.set(key, previous ? { ...previous, ...entry } : entry);
  }
  for (const entry of overlay.added) map.set(keyOf(entry), entry);
  for (const removed of overlay.removed) map.delete(removed);
  return Array.from(map.values());
}

/* ------------------------------ Supabase ---------------------------------- */

const REGISTRY_PAGE_SIZE = 1000;
const REGISTRY_MAX_ROWS = 10000;

async function fetchRemoteRegistry(): Promise<SegregationCode[] | null> {
  try {
    // PostgREST corta cada respuesta en `max-rows` (1000 por defecto en
    // Supabase), aunque se pida `.limit(5000)`. Se pagina con `range` hasta
    // recibir una página vacía para traer el padrón completo.
    const rows: Record<string, unknown>[] = [];
    let from = 0;
    while (from < REGISTRY_MAX_ROWS) {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .order('codigo', { ascending: true })
        .range(from, from + REGISTRY_PAGE_SIZE - 1);
      if (error || !data) {
        if (!rows.length) return null;
        break;
      }
      if (!data.length) break;
      rows.push(...(data as Record<string, unknown>[]));
      from += data.length;
    }
    return rows
      .map((row) => normalizeEntry(row))
      .filter((item): item is SegregationCode => !!item);
  } catch {
    return null;
  }
}

/** Completa las coordenadas de los códigos antiguos con el punto de demostración. */
function withDemoLocation(code: SegregationCode): SegregationCode {
  if (segregationCodeCoordinate(code)) return code;
  const demo = DEMO_SEGREGATION_CODES.find((item) => item.codigo === code.codigo);
  const coordinate = demo ? segregationCodeCoordinate(demo) : null;
  if (!demo || !coordinate) return code;
  return {
    ...code,
    latitude: coordinate.latitude,
    longitude: coordinate.longitude,
    routeId: code.routeId ?? demo.routeId,
  };
}

/* ------------------------------- Lectura ---------------------------------- */

/**
 * Padrón completo para el panel: el oficial, más los registros de Supabase y
 * los cambios guardados en este dispositivo.
 */
export async function loadSegregationRegistry(): Promise<SegregationRegistry> {
  const [remote, overlay] = await Promise.all([fetchRemoteRegistry(), readOverlay()]);
  const merged = applyOverlay(mergeEntries([], remote ?? []), overlay)
    .map(withDemoLocation);
  const source: EnSegregationSource = remote || !(overlay.added.length || overlay.updated.length || overlay.removed.length)
    ? 'supabase'
    : 'local';
  return { codes: sortCodes(merged), source };
}

/**
 * Catálogo válido para el conductor: solo los vecinos activos. Mantiene el
 * mismo contrato que antes (`source` indica Supabase, cambios locales o padrón).
 */
export async function loadSegregationCodes(): Promise<SegregationCatalog> {
  const registry = await loadSegregationRegistry();
  return {
    codes: registry.codes.filter((item) => item.activo && isScannableSegregationEntry(item)),
    source: registry.source,
  };
}

/**
 * Casas del padrón que se pueden dibujar en el mapa sin datos personales.
 *
 * Solo llevan código de vivienda, zona, ruta y coordenadas. El padrón completo
 * (DNI, nombres y direcciones) se consulta desde Supabase con RLS.
 */
export const LOCAL_SEGREGATION_HOUSES: SegregationCode[] = PADRON_HOUSES.map(
  ([codigoVivienda, zona, routeId, latitude, longitude], index) => ({
    codigo: `padron-casa-${index}`,
    codigoVivienda: codigoVivienda || undefined,
    titular: 'Casa empadronada',
    sector: zona ? `Zona ${zona}` : 'Padrón de segregación',
    zona: zona || undefined,
    routeId: routeId || undefined,
    latitude,
    longitude,
    activo: true,
    origen: 'padron' as const,
  }),
);

/** Los códigos ECO-SEG de demostración no se mezclan con las casas reales del padrón. */
function isDemoHouse(code: SegregationCode): boolean {
  return code.origen === 'demo' || code.codigo.startsWith('ECO-SEG-');
}

/** Carga las casas ubicadas: las del catálogo local más las que llegan de Supabase. */
export async function loadSegregationHouses(): Promise<SegregationCode[]> {
  const registry = await loadSegregationRegistry();
  const remote = registry.codes.filter((code) => (
    code.activo && !isDemoHouse(code) && !!segregationCodeCoordinate(code)
  ));
  const seen = new Set<string>();
  return mergeEntries(LOCAL_SEGREGATION_HOUSES, remote).filter((code) => {
    if (!code.activo || isDemoHouse(code)) return false;
    const coordinate = segregationCodeCoordinate(code);
    if (!coordinate) return false;
    // Evita duplicar una casa que ya llegó del padrón remoto.
    const key = `${coordinate.latitude.toFixed(5)},${coordinate.longitude.toFixed(5)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/* ------------------------- Padrón (administración) ------------------------- */

/**
 * Registro de vecinos empadronados para segregación en origen. Incluye los
 * inactivos para que el administrador pueda reactivarlos o quitarlos.
 */
export type SegregationRegistry = {
  codes: SegregationCode[];
  source: EnSegregationSource;
};

export type SegregationMutationResult = {
  codes: SegregationCode[];
  mode: 'supabase' | 'local';
};

export type SegregationAddResult = SegregationMutationResult & { entry: SegregationCode };

/** Siguiente código libre de la numeración antigua (ECO-SEG-0001, 0002, …). */
export function nextSegregationCode(codes: SegregationCode[]): string {
  const max = codes.reduce((acc, item) => {
    const match = /^ECO-SEG-(\d{4})$/.exec(item.codigo);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `${SEGREGATION_CODE_PREFIX}${String(max + 1).padStart(4, '0')}`;
}

export type SegregationEntryInput = {
  dni: string;
  titular: string;
  sector: string;
  /** Punto de la casa elegido en el mapa; opcional, pero necesario para verla en el mapa. */
  coordinate?: Coordinate | null;
  codigoVivienda?: string;
  zona?: string;
  habitantes?: number;
  celular?: string;
  correo?: string;
  tipoResiduos?: string;
  tipoEstablecimiento?: string;
  participoAntes?: boolean;
};

function remoteRow(entry: SegregationCode): Record<string, unknown> {
  const coordinate = segregationCodeCoordinate(entry);
  const row: Record<string, unknown> = {
    codigo: entry.codigo,
    dni: entry.dni ?? (DNI_PATTERN.test(entry.codigo) ? entry.codigo : null),
    titular: entry.titular,
    sector: entry.sector,
    direccion: entry.direccion ?? entry.sector,
    codigo_vivienda: entry.codigoVivienda ?? null,
    zona: entry.zona ?? null,
    activo: entry.activo,
  };
  if (entry.routeId) row.ruta_id = entry.routeId;
  if (entry.habitantes != null) row.habitantes = entry.habitantes;
  if (entry.celular) row.celular = entry.celular;
  if (entry.correo) row.correo = entry.correo;
  if (entry.tipoResiduos) row.tipo_residuos = entry.tipoResiduos;
  if (entry.tipoEstablecimiento) row.tipo_establecimiento = entry.tipoEstablecimiento;
  if (entry.participoAntes != null) row.participo_antes = entry.participoAntes;
  if (entry.dniDeclarado) row.dni_declarado = entry.dniDeclarado;
  if (entry.numeroPadron != null) row.numero_padron = entry.numeroPadron;
  if (coordinate) {
    row.latitud = coordinate.latitude;
    row.longitud = coordinate.longitude;
  }
  return row;
}

async function pushRemote(entry: SegregationCode, remove = false): Promise<boolean> {
  try {
    if (remove) {
      const keys = entryKeys(entry);
      for (const key of keys) {
        const { error } = await supabase.from(TABLE).delete().eq('codigo', key);
        if (error) return false;
      }
      return true;
    }
    const { error } = await supabase.from(TABLE).upsert(remoteRow(entry), { onConflict: 'codigo' });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Empadrona a un vecino por DNI. El DNI es obligatorio y único: es el dato que
 * el conductor escanea o escribe para reconocerlo.
 */
export async function addSegregationEntry(
  input: SegregationEntryInput,
  current: SegregationCode[],
): Promise<SegregationAddResult> {
  const dni = normalizeDni(input.dni);
  if (!DNI_PATTERN.test(dni)) {
    throw new Error('El DNI debe tener 8 dígitos. Ejemplo: 04054948.');
  }
  if (current.some((item) => (item.dni || item.codigo) === dni)) {
    throw new Error(`El DNI ${dni} ya pertenece a un vecino del padrón.`);
  }
  const titular = input.titular.trim();
  if (!titular) throw new Error('Escribe el nombre del vecino o de la familia.');
  if (titular.length > 120) throw new Error('El nombre no puede superar los 120 caracteres.');
  const sector = input.sector.trim();
  if (sector.length < 3) throw new Error('Indica la dirección o el sector donde vive el vecino.');
  if (sector.length > 120) throw new Error('La dirección no puede superar los 120 caracteres.');
  if (input.coordinate != null && !isCoordinate(input.coordinate)) {
    throw new Error('El punto de la casa no es válido. Vuelve a marcarlo en el mapa.');
  }

  const codigoVivienda = (input.codigoVivienda || '').trim().toUpperCase().replace(/\s+/g, '');
  const house = findPadronHouseByCode(codigoVivienda);
  const coordinate = input.coordinate && isCoordinate(input.coordinate)
    ? input.coordinate
    : house?.coordinate ?? null;
  const zona = (input.zona || '').trim() || house?.zona || undefined;
  const habitantes = input.habitantes != null && Number.isFinite(input.habitantes) && input.habitantes >= 0
    ? Math.trunc(input.habitantes)
    : undefined;
  const celular = (input.celular || '').trim();
  const correo = (input.correo || '').trim();
  const tipoResiduos = (input.tipoResiduos || '').trim();
  const tipoEstablecimiento = (input.tipoEstablecimiento || '').trim();
  const entry: SegregationCode = {
    codigo: dni,
    dni,
    titular,
    sector,
    direccion: sector,
    activo: true,
    origen: 'manual',
    ...(codigoVivienda ? { codigoVivienda } : {}),
    ...(zona ? { zona } : {}),
    ...(coordinate
      ? { latitude: coordinate.latitude, longitude: coordinate.longitude, routeId: nearestRouteForCoordinate(coordinate).id }
      : {}),
    ...(habitantes !== undefined ? { habitantes } : {}),
    ...(celular ? { celular } : {}),
    ...(correo ? { correo } : {}),
    ...(tipoResiduos ? { tipoResiduos } : {}),
    ...(tipoEstablecimiento ? { tipoEstablecimiento } : {}),
    ...(input.participoAntes != null ? { participoAntes: input.participoAntes } : {}),
  };
  const codes = sortCodes([...current, entry]);
  const synced = await pushRemote(entry);
  const overlay = await readOverlay();
  const added = [...overlay.added.filter((item) => keyOf(item) !== dni), entry];
  await writeOverlay({
    ...overlay,
    added,
    removed: overlay.removed.filter((key) => key !== dni),
  });
  return { codes, mode: synced ? 'supabase' : 'local', entry };
}

export type SegregationImportResult = SegregationMutationResult & {
  added: number;
  skipped: number;
  issues: { row: number; name: string; reason: string }[];
};

/** Fila completa para un upsert masivo con las mismas columnas en cada registro. */
function completeRemoteRow(entry: SegregationCode): Record<string, unknown> {
  const coordinate = segregationCodeCoordinate(entry);
  return {
    codigo: entry.codigo,
    dni: entry.dni ?? (DNI_PATTERN.test(entry.codigo) ? entry.codigo : null),
    dni_declarado: entry.dniDeclarado ?? null,
    numero_padron: entry.numeroPadron ?? null,
    titular: entry.titular,
    sector: entry.sector,
    direccion: entry.direccion ?? entry.sector,
    codigo_vivienda: entry.codigoVivienda ?? null,
    zona: entry.zona ?? null,
    ruta_id: entry.routeId ?? null,
    latitud: coordinate ? coordinate.latitude : null,
    longitud: coordinate ? coordinate.longitude : null,
    tipo_residuos: entry.tipoResiduos ?? null,
    habitantes: entry.habitantes ?? null,
    celular: entry.celular ?? null,
    correo: entry.correo ?? null,
    tipo_establecimiento: entry.tipoEstablecimiento ?? null,
    participo_antes: entry.participoAntes ?? null,
    activo: entry.activo,
  };
}

function maxEcoSegregationNumber(codes: SegregationCode[]): number {
  const max = codes.reduce((acc, item) => {
    const match = /^ECO-SEG-(\d{4})$/.exec(item.codigo);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return Math.max(5000, max);
}

/**
 * Importa personas a la padrón desde Excel/CSV. Las filas con un DNI que ya
 * existe se omiten; las filas sin DNI válido se agregan como «Sin DNI» con un
 * código ECO-SEG libre. Si el código de vivienda coincide con una casa del
 * padrón, se asigna su ruta, zona y coordenadas automáticamente.
 */
export async function importSegregationEntries(
  people: ImportedPerson[],
  current: SegregationCode[],
): Promise<SegregationImportResult> {
  const existing = new Set<string>();
  const existingPeople = new Set<string>();
  const personKey = (titular: string, codigoVivienda: string | undefined, direccion: string | undefined) => {
    const clean = (value: string | undefined) => (value || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
    const name = clean(titular);
    const code = clean(codigoVivienda);
    const address = clean(direccion);
    return code ? `${name}|${code}` : `${name}|${address}`;
  };
  for (const item of current) {
    for (const key of entryKeys(item)) existing.add(key);
    existingPeople.add(personKey(item.titular, item.codigoVivienda, item.direccion ?? item.sector));
  }
  const seen = new Set<string>();
  const seenPeople = new Set<string>();
  const issues: { row: number; name: string; reason: string }[] = [];
  const added: SegregationCode[] = [];
  let skipped = 0;
  let ecoCounter = maxEcoSegregationNumber(current);

  for (const person of people) {
    const titular = person.titular.trim().slice(0, 120);
    if (!titular) {
      skipped += 1;
      issues.push({ row: person.rowNumber, name: person.titular, reason: 'Sin nombre' });
      continue;
    }
    const codigoVivienda = (person.codigoVivienda || '').trim().toUpperCase().replace(/\s+/g, '');
    const personIdentity = personKey(titular, codigoVivienda, person.direccion);
    let dni = person.dni && DNI_PATTERN.test(person.dni) ? person.dni : '';
    let dniDeclarado = !dni && person.dniRaw ? person.dniRaw : undefined;
    let codigo = '';
    if (dni) {
      if (existing.has(dni)) {
        skipped += 1;
        issues.push({ row: person.rowNumber, name: titular, reason: `El DNI ${dni} ya está en el padrón` });
        continue;
      }
      if (seen.has(dni)) {
        // DNI repetido dentro del archivo (dos personas con el mismo número):
        // la segunda se conserva como «Sin DNI» guardando el DNI declarado.
        dniDeclarado = dni;
        dni = '';
      } else {
        codigo = dni;
      }
    }
    if (!dni) {
      if (existingPeople.has(personIdentity) || seenPeople.has(personIdentity)) {
        skipped += 1;
        issues.push({ row: person.rowNumber, name: titular, reason: 'Ya existe una persona con ese nombre y vivienda/dirección' });
        continue;
      }
      do {
        ecoCounter += 1;
        codigo = `${SEGREGATION_CODE_PREFIX}${String(ecoCounter).padStart(4, '0')}`;
      } while (existing.has(codigo) || seen.has(codigo));
    }
    seen.add(codigo);
    if (dni) seen.add(dni);
    seenPeople.add(personIdentity);

    const house = findPadronHouseByCode(codigoVivienda);
    const explicitCoordinate = person.latitude != null && person.longitude != null
      && isCoordinate({ latitude: person.latitude, longitude: person.longitude })
      ? { latitude: person.latitude, longitude: person.longitude }
      : null;
    const coordinate = explicitCoordinate ?? house?.coordinate ?? null;
    const explicitRoute = person.routeId ? normalizeRouteId(person.routeId) : '';
    const routeId = /^ruta-[1-6]$/.test(explicitRoute)
      ? explicitRoute
      : house?.routeId || (coordinate ? nearestRouteForCoordinate(coordinate).id : '');
    const zona = (person.zona || '').trim() || house?.zona || undefined;
    const direccion = (person.direccion.trim() || 'Pillcomarca').slice(0, 120);

    const entry: SegregationCode = {
      codigo,
      ...(dni ? { dni } : {}),
      ...(dniDeclarado ? { dniDeclarado } : {}),
      titular,
      sector: direccion,
      direccion,
      activo: true,
      origen: 'manual',
      ...(codigoVivienda ? { codigoVivienda } : {}),
      ...(zona ? { zona } : {}),
      ...(routeId ? { routeId } : {}),
      ...(coordinate ? { latitude: coordinate.latitude, longitude: coordinate.longitude } : {}),
      ...(person.habitantes != null ? { habitantes: person.habitantes } : {}),
      ...(person.celular ? { celular: person.celular } : {}),
      ...(person.correo ? { correo: person.correo } : {}),
      ...(person.tipoResiduos ? { tipoResiduos: person.tipoResiduos } : {}),
      ...(person.tipoEstablecimiento ? { tipoEstablecimiento: person.tipoEstablecimiento } : {}),
      ...(person.participoAntes != null ? { participoAntes: person.participoAntes } : {}),
      ...(person.numeroPadron != null ? { numeroPadron: person.numeroPadron } : {}),
    };
    added.push(entry);
  }

  if (!added.length) {
    return { codes: sortCodes(current), mode: 'supabase', added: 0, skipped, issues };
  }

  let synced = true;
  for (let index = 0; index < added.length; index += 200) {
    const batch = added.slice(index, index + 200);
    let batchOk = false;
    try {
      const { error } = await supabase
        .from(TABLE)
        .upsert(batch.map(completeRemoteRow), { onConflict: 'codigo' });
      batchOk = !error;
    } catch {
      batchOk = false;
    }
    if (!batchOk) {
      for (const entry of batch) {
        const ok = await pushRemote(entry);
        if (!ok) synced = false;
      }
    }
  }

  const overlay = await readOverlay();
  const newKeys = new Set(added.map(keyOf));
  await writeOverlay({
    ...overlay,
    added: [...overlay.added.filter((item) => !newKeys.has(keyOf(item))), ...added],
    removed: overlay.removed.filter((key) => !newKeys.has(key)),
  });

  return { codes: sortCodes([...current, ...added]), mode: synced ? 'supabase' : 'local', added: added.length, skipped, issues };
}

/** Ubica (o corrige) la casa de un vecino ya empadronado sobre el mapa. */
export async function setSegregationLocation(
  codigo: string,
  coordinate: Coordinate,
  current: SegregationCode[],
): Promise<SegregationMutationResult> {
  if (!isCoordinate(coordinate)) throw new Error('Marca una ubicación válida en el mapa.');
  const routeId = nearestRouteForCoordinate(coordinate).id;
  const target = current.find((item) => entryKeys(item).includes(codigo));
  const codes = sortCodes(current.map((item) => entryKeys(item).includes(codigo)
    ? { ...item, latitude: coordinate.latitude, longitude: coordinate.longitude, routeId }
    : item));
  const updated = target
    ? { ...target, latitude: coordinate.latitude, longitude: coordinate.longitude, routeId }
    : null;
  const synced = updated ? await pushRemote(updated) : false;
  if (updated) {
    const overlay = await readOverlay();
    const key = keyOf(updated);
    await writeOverlay({
      ...overlay,
      updated: [...overlay.updated.filter((item) => keyOf(item) !== key), updated],
    });
  }
  return { codes, mode: synced ? 'supabase' : 'local' };
}

/** Da de baja o reactiva un vecino sin borrar su historial de entregas. */
export async function setSegregationActive(
  codigo: string,
  activo: boolean,
  current: SegregationCode[],
): Promise<SegregationMutationResult> {
  const target = current.find((item) => entryKeys(item).includes(codigo));
  const codes = sortCodes(current.map((item) => entryKeys(item).includes(codigo) ? { ...item, activo } : item));
  const updated = target ? { ...target, activo } : null;
  const synced = updated ? await pushRemote(updated) : false;
  if (updated) {
    const overlay = await readOverlay();
    const key = keyOf(updated);
    await writeOverlay({
      ...overlay,
      updated: [...overlay.updated.filter((item) => keyOf(item) !== key), updated],
      removed: activo ? overlay.removed.filter((item) => item !== key) : overlay.removed,
    });
  }
  return { codes, mode: synced ? 'supabase' : 'local' };
}

/** Quita al vecino del padrón: deja de poder registrar entregas. */
export async function removeSegregationEntry(
  codigo: string,
  current: SegregationCode[],
): Promise<SegregationMutationResult> {
  const target = current.find((item) => entryKeys(item).includes(codigo));
  const codes = current.filter((item) => !entryKeys(item).includes(codigo));
  const keys = target ? entryKeys(target) : [codigo];
  const synced = target ? await pushRemote(target, true) : false;
  const overlay = await readOverlay();
  await writeOverlay({
    added: overlay.added.filter((item) => !keys.includes(keyOf(item))),
    updated: overlay.updated.filter((item) => !keys.includes(keyOf(item))),
    removed: Array.from(new Set([...overlay.removed, ...keys])),
  });
  return { codes, mode: synced ? 'supabase' : 'local' };
}

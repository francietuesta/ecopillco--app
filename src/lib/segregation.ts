import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

/**
 * Módulo de segregación en origen.
 *
 * Cada vecino empadronado recibe un código impreso en su tarjeta o bolsa
 * (por ejemplo `ECO-SEG-0001`). El conductor escanea ese QR durante la
 * tipificación de segregación y el código queda asociado a la parada.
 *
 * Supabase es la fuente principal (`codigos_segregacion`), con una copia local
 * para trabajar sin conexión y un catálogo de demostración para los primeros
 * despliegues. Solo se aceptan códigos con el formato determinado y, cuando el
 * catálogo está disponible, que además estén registrados y activos.
 */

export type SegregationCode = {
  codigo: string;
  sector: string;
  titular: string;
  activo: boolean;
};

export type SegregationCatalog = {
  codes: SegregationCode[];
  source: 'supabase' | 'local' | 'demo';
};

export const SEGREGATION_CODE_PREFIX = 'ECO-SEG-';
export const SEGREGATION_CODE_PATTERN = /^ECO-SEG-\d{4}$/;

const TABLE = 'codigos_segregacion';
const CACHE_KEY = 'ecopillco:codigos-segregacion:v1';

/** Códigos de arranque para poder probar el flujo antes de cargar el padrón. */
export const DEMO_SEGREGATION_CODES: SegregationCode[] = [
  { codigo: 'ECO-SEG-0001', sector: 'Cayhuayna · eje Universitaria', titular: 'Familia Quispe', activo: true },
  { codigo: 'ECO-SEG-0002', sector: 'Cayhuayna · eje Universitaria', titular: 'Familia Rojas', activo: true },
  { codigo: 'ECO-SEG-0003', sector: 'Cayhuayna · eje Universitaria', titular: 'Familia Ramos', activo: true },
  { codigo: 'ECO-SEG-0004', sector: 'Cayhuayna · eje Universitaria', titular: 'Familia Vega', activo: true },
  { codigo: 'ECO-SEG-0005', sector: 'Cayhuayna · eje Juan Velasco', titular: 'Familia Flores', activo: true },
  { codigo: 'ECO-SEG-0006', sector: 'Cayhuayna · eje Juan Velasco', titular: 'Familia Chávez', activo: true },
  { codigo: 'ECO-SEG-0007', sector: 'Cayhuayna · eje Juan Velasco', titular: 'Familia Torres', activo: true },
  { codigo: 'ECO-SEG-0008', sector: 'Cayhuayna · eje Juan Velasco', titular: 'Familia Mendoza', activo: true },
  { codigo: 'ECO-SEG-0009', sector: 'Pillcomarca · eje Túpac Amaru', titular: 'Familia Salazar', activo: true },
  { codigo: 'ECO-SEG-0010', sector: 'Pillcomarca · eje Túpac Amaru', titular: 'Familia Huamán', activo: true },
  { codigo: 'ECO-SEG-0011', sector: 'Pillcomarca · eje Túpac Amaru', titular: 'Familia Espinoza', activo: true },
  { codigo: 'ECO-SEG-0012', sector: 'Pillcomarca · eje Túpac Amaru', titular: 'Familia Paredes', activo: true },
];

/**
 * Accepts plain codes (`ECO-SEG-0001`), four digits (`0001`) or a URL whose
 * payload contains the code, which is how printed QR cards are usually encoded.
 */
export function normalizeSegregationCode(value: string): string {
  const text = value.trim();
  if (!text) return '';
  const embedded = /ECO[\s_-]*SEG[\s_-]*(\d{4})(?!\d)/i.exec(text);
  if (embedded) return `${SEGREGATION_CODE_PREFIX}${embedded[1]}`;
  const digits = /^\d{1,4}$/.exec(text);
  if (digits) return `${SEGREGATION_CODE_PREFIX}${digits[0].padStart(4, '0')}`;
  return text.toUpperCase();
}

export function isValidSegregationCodeFormat(code: string): boolean {
  return SEGREGATION_CODE_PATTERN.test(code);
}

export function findSegregationCode(code: string, catalog: SegregationCode[]): SegregationCode | null {
  const normalized = normalizeSegregationCode(code);
  return catalog.find((item) => item.codigo === normalized && item.activo) ?? null;
}

function normalizeEntry(row: Record<string, unknown>): SegregationCode | null {
  const codigo = normalizeSegregationCode(String(row.codigo ?? row.code ?? ''));
  if (!isValidSegregationCodeFormat(codigo)) return null;
  return {
    codigo,
    sector: String(row.sector || 'Pillcomarca'),
    titular: String(row.titular || row.nombre || ''),
    activo: row.activo === undefined ? true : Boolean(row.activo),
  };
}

async function readCache(): Promise<SegregationCode[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(normalizeEntry)
      .filter((item): item is SegregationCode => !!item)
      .slice(0, 500);
  } catch {
    return null;
  }
}

async function writeCache(codes: SegregationCode[]): Promise<void> {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(codes.slice(0, 500)));
}

async function fetchRemoteCodes(): Promise<SegregationCode[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('codigo, sector, titular, activo')
      .eq('activo', true)
      .order('codigo', { ascending: true })
      .limit(500);
    if (error || !data) return null;
    return data
      .map((row) => normalizeEntry(row as Record<string, unknown>))
      .filter((item): item is SegregationCode => !!item);
  } catch {
    return null;
  }
}

/**
 * Loads the valid codes: Supabase first, then the offline copy and finally the
 * demonstration catalog. An empty remote catalog is respected (no codes issued).
 */
export async function loadSegregationCodes(): Promise<SegregationCatalog> {
  const [remote, cached] = await Promise.all([fetchRemoteCodes(), readCache()]);
  if (remote) {
    await writeCache(remote).catch(() => undefined);
    return { codes: remote, source: 'supabase' };
  }
  if (cached !== null) return { codes: cached, source: 'local' };
  return { codes: DEMO_SEGREGATION_CODES, source: 'demo' };
}

/* ------------------------- Padrón (administración) ------------------------- */

/**
 * Registro de vecinos empadronados para segregación en origen. Incluye los
 * códigos inactivos para que el administrador pueda reactivarlos o quitarlos.
 */
export type SegregationRegistry = {
  codes: SegregationCode[];
  source: 'supabase' | 'local' | 'demo';
};

export type SegregationMutationResult = {
  codes: SegregationCode[];
  mode: 'supabase' | 'local';
};

export type SegregationAddResult = SegregationMutationResult & { entry: SegregationCode };

const REGISTRY_KEY = 'ecopillco:codigos-segregacion:registro:v1';

function sortCodes(codes: SegregationCode[]): SegregationCode[] {
  return [...codes].sort((a, b) => a.codigo.localeCompare(b.codigo)).slice(0, 1000);
}

async function readRegistryCache(): Promise<SegregationCode[] | null> {
  try {
    const raw = await AsyncStorage.getItem(REGISTRY_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return sortCodes(parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(normalizeEntry)
      .filter((item): item is SegregationCode => !!item));
  } catch {
    return null;
  }
}

/** Guarda el padrón en el dispositivo y sincroniza los códigos activos del conductor. */
async function writeRegistryCache(codes: SegregationCode[]): Promise<void> {
  const list = sortCodes(codes);
  await AsyncStorage.setItem(REGISTRY_KEY, JSON.stringify(list));
  await writeCache(list.filter((item) => item.activo)).catch(() => undefined);
}

async function fetchRemoteRegistry(): Promise<SegregationCode[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('codigo, sector, titular, activo')
      .order('codigo', { ascending: true })
      .limit(1000);
    if (error || !data) return null;
    return sortCodes(data
      .map((row) => normalizeEntry(row as Record<string, unknown>))
      .filter((item): item is SegregationCode => !!item));
  } catch {
    return null;
  }
}

/** Siguiente código libre del padrón (ECO-SEG-0001, 0002, …). */
export function nextSegregationCode(codes: SegregationCode[]): string {
  const max = codes.reduce((acc, item) => {
    const match = /^ECO-SEG-(\d{4})$/.exec(item.codigo);
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `${SEGREGATION_CODE_PREFIX}${String(max + 1).padStart(4, '0')}`;
}

export async function loadSegregationRegistry(): Promise<SegregationRegistry> {
  const [remote, cached] = await Promise.all([fetchRemoteRegistry(), readRegistryCache()]);
  if (remote) {
    await writeRegistryCache(remote).catch(() => undefined);
    return { codes: remote, source: 'supabase' };
  }
  if (cached) return { codes: cached, source: 'local' };
  return { codes: sortCodes(DEMO_SEGREGATION_CODES), source: 'demo' };
}

export type SegregationEntryInput = {
  codigo?: string;
  titular: string;
  sector: string;
};

/**
 * Empadrona un vecino. El código es opcional: si se deja vacío se usa el
 * siguiente número libre. Si Supabase no está disponible, la fila se guarda en
 * el dispositivo para no perder el trabajo del administrador.
 */
export async function addSegregationEntry(
  input: SegregationEntryInput,
  current: SegregationCode[],
): Promise<SegregationAddResult> {
  const rawCode = input.codigo?.trim() ? input.codigo : nextSegregationCode(current);
  const codigo = normalizeSegregationCode(rawCode);
  if (!isValidSegregationCodeFormat(codigo)) {
    throw new Error('El código debe tener el formato ECO-SEG-0001 (cuatro dígitos).');
  }
  if (current.some((item) => item.codigo === codigo)) {
    throw new Error(`El código ${codigo} ya pertenece a otro vecino del padrón.`);
  }
  const titular = input.titular.trim();
  if (!titular) throw new Error('Escribe el nombre del vecino o de la familia.');
  if (titular.length > 120) throw new Error('El nombre no puede superar los 120 caracteres.');
  const sector = input.sector.trim();
  if (sector.length < 3) throw new Error('Indica el sector o la calle donde vive el vecino.');
  if (sector.length > 120) throw new Error('El sector no puede superar los 120 caracteres.');

  const entry: SegregationCode = { codigo, titular, sector, activo: true };
  const codes = sortCodes([...current, entry]);
  try {
    const { error } = await supabase.from(TABLE).insert(entry);
    if (!error) return { codes, mode: 'supabase', entry };
  } catch {
    // Sin conexión o sin tabla: se guarda la copia local.
  }
  await writeRegistryCache(codes);
  return { codes, mode: 'local', entry };
}

/** Da de baja o reactiva un vecino sin borrar su historial de entregas. */
export async function setSegregationActive(
  codigo: string,
  activo: boolean,
  current: SegregationCode[],
): Promise<SegregationMutationResult> {
  const codes = sortCodes(current.map((item) => item.codigo === codigo ? { ...item, activo } : item));
  try {
    const { error } = await supabase.from(TABLE).update({ activo }).eq('codigo', codigo);
    if (!error) return { codes, mode: 'supabase' };
  } catch {
    // Copia local.
  }
  await writeRegistryCache(codes);
  return { codes, mode: 'local' };
}

/** Quita definitivamente al vecino del padrón. */
export async function removeSegregationEntry(
  codigo: string,
  current: SegregationCode[],
): Promise<SegregationMutationResult> {
  const codes = current.filter((item) => item.codigo !== codigo);
  try {
    const { error } = await supabase.from(TABLE).delete().eq('codigo', codigo);
    if (!error) return { codes, mode: 'supabase' };
  } catch {
    // Copia local.
  }
  await writeRegistryCache(codes);
  return { codes, mode: 'local' };
}


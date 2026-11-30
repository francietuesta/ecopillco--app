import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { normalizeSegregationCode } from '@/lib/segregation';
import {
  MATERIAL_TYPES, type MaterialState, type MaterialType,
} from '@/lib/waste-typing';

/**
 * Saldo ecológico del vecino.
 *
 * Suma los kilos que el camión de segregación registró con el código `ECO-SEG`
 * del vecino (`registros_residuos.codigo_segregacion`). El detalle se muestra
 * siempre por material, que es el dato que la municipalidad ya captura en la
 * tipificación.
 *
 * Pendiente de definir con la municipalidad:
 *  - Cómo se vincula la cuenta del vecino con su código (mientras tanto se usa
 *    `usuarios.codigo_segregacion`, la copia local o el ejemplo de demostración).
 *  - La tarifa oficial del saldo. Por ahora los kilos se convierten en
 *    "eco-puntos" con la regla provisional de `ECO_POINTS`; basta cambiarla
 *    aquí para que toda la app use la nueva.
 */

/** Regla provisional de conversión (se reemplazará por la tarifa oficial). */
export const ECO_POINTS = {
  perKg: 10,
  /** Los materiales contaminados o mezclados valen menos. */
  stateFactor: { limpio_seco: 1, mezclado: 0.6, contaminado: 0.3 } as Record<MaterialState, number>,
};

export type BalanceRow = {
  tipificacion_id: string;
  material: MaterialType;
  kg: number;
  state: MaterialState;
  sector: string;
  created_at: string;
};

export type MaterialBalance = {
  id: MaterialType;
  label: string;
  kg: number;
  deliveries: number;
};

export type CitizenBalance = {
  codigo: string;
  totalKg: number;
  stops: number;
  points: number;
  byMaterial: MaterialBalance[];
  lastDelivery: string | null;
  sector: string;
  /** `demo` son cifras de ejemplo: la cuenta todavía no está vinculada. */
  source: 'supabase' | 'local' | 'demo';
};

const CODE_KEY = 'ecopillco:codigo-segregacion';
const CODE_PATTERN = /^ECO-SEG-\d{4}$/;

export function formatPoints(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Eco-puntos provisionales de una entrega según material y estado. */
export function pointsFor(kg: number, state: MaterialState): number {
  const factor = ECO_POINTS.stateFactor[state] ?? 1;
  return kg * ECO_POINTS.perKg * factor;
}

function normalizeMaterial(value: unknown): MaterialType {
  return MATERIAL_TYPES.some((type) => type.id === value) ? value as MaterialType : 'otros';
}

function normalizeState(value: unknown): MaterialState {
  if (value === 'mezclado' || value === 'contaminado') return value;
  return 'limpio_seco';
}

/** Agrupa las filas por material y calcula kilos, entregas y eco-puntos. */
export function balanceFromRows(codigo: string, rows: BalanceRow[], source: CitizenBalance['source'] = 'supabase'): CitizenBalance {
  const byMaterial = MATERIAL_TYPES.map((type) => {
    const matches = rows.filter((row) => row.material === type.id);
    return {
      id: type.id,
      label: type.label,
      kg: matches.reduce((sum, row) => sum + row.kg, 0),
      deliveries: new Set(matches.map((row) => row.tipificacion_id)).size,
    };
  });
  return {
    codigo,
    totalKg: rows.reduce((sum, row) => sum + row.kg, 0),
    stops: new Set(rows.map((row) => row.tipificacion_id)).size,
    points: rows.reduce((sum, row) => sum + pointsFor(row.kg, row.state), 0),
    byMaterial,
    lastDelivery: rows.reduce<string | null>(
      (latest, row) => (!latest || row.created_at > latest ? row.created_at : latest),
      null,
    ),
    sector: rows[0]?.sector || '',
    source,
  };
}

/** Código guardado en este dispositivo para la cuenta indicada. */
export async function storedSegregationCode(profileId?: string): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(`${CODE_KEY}:${profileId ?? 'invitado'}`);
    const code = (raw || '').trim().toUpperCase();
    return CODE_PATTERN.test(code) ? code : '';
  } catch {
    return '';
  }
}

/** Guarda el código en el dispositivo; listo para cuando se defina el alta. */
export async function saveSegregationCode(profileId: string | undefined, code: string): Promise<void> {
  const clean = code.trim().toUpperCase();
  await AsyncStorage.setItem(`${CODE_KEY}:${profileId ?? 'invitado'}`, CODE_PATTERN.test(clean) ? clean : '');
}

function linkErrorMessage(message: string): string {
  const text = message.toUpperCase();
  if (text.includes('CODIGO_INVALIDO')) return 'El código debe tener el formato ECO-SEG-0000.';
  if (text.includes('CODIGO_NO_REGISTRADO')) {
    return 'Ese código no está registrado o está inactivo. Pide a la administración que lo habilite.';
  }
  if (text.includes('CODIGO_YA_VINCULADO')) {
    return 'Ese código ya está vinculado a otra cuenta. Si es tuyo, contacta a la administración.';
  }
  if (text.includes('CUENTA_NO_ENCONTRADA')) return 'No encontramos tu perfil. Cierra sesión y vuelve a entrar.';
  if (text.includes('SESION_REQUERIDA')) return 'Tu sesión expiró. Cierra sesión y vuelve a entrar.';
  if (text.includes('ECOPILLCO_LINK_SEGREGATION_CODE') || text.includes('DOES NOT EXIST')) {
    return 'Falta aplicar la migración de vinculación de segregación en Supabase.';
  }
  return 'No pudimos vincular el código. Revisa tu conexión e inténtalo otra vez.';
}

/**
 * Claims an issued code for the signed-in citizen. The database validates that
 * the code exists, is active and is not already used by another account.
 */
export async function linkCitizenSegregationCode(profileId: string | undefined, raw: string): Promise<string> {
  const code = normalizeSegregationCode(raw);
  if (!CODE_PATTERN.test(code)) throw new Error('El código debe tener el formato ECO-SEG-0000.');
  if (!profileId) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
  const { data, error } = await supabase.rpc('ecopillco_link_segregation_code', { p_codigo: code });
  if (error) throw new Error(linkErrorMessage(error.message || ''));
  const linked = typeof data === 'string' && data.trim() ? data.trim().toUpperCase() : code;
  await saveSegregationCode(profileId, linked);
  return linked;
}

export async function unlinkCitizenSegregationCode(profileId: string | undefined): Promise<void> {
  if (!profileId) return;
  const { error } = await supabase.rpc('ecopillco_unlink_segregation_code');
  if (error) throw new Error(linkErrorMessage(error.message || ''));
  await saveSegregationCode(profileId, '');
}

async function remoteSegregationCode(profileId: string): Promise<string> {
  try {
    const { data, error } = await supabase
      .from('usuarios')
      .select('codigo_segregacion')
      .eq('id', profileId)
      .maybeSingle();
    if (error || !data) return '';
    const code = String((data as Record<string, unknown>).codigo_segregacion ?? '').trim().toUpperCase();
    return CODE_PATTERN.test(code) ? code : '';
  } catch {
    // La columna todavía no existe o RLS no permite leerla: seguimos con lo local.
    return '';
  }
}

/** Código del vecino: perfil, copia local o cadena vacía si aún no está vinculado. */
export async function resolveSegregationCode(profileId?: string): Promise<string> {
  const remote = profileId ? await remoteSegregationCode(profileId) : '';
  if (remote) return remote;
  return storedSegregationCode(profileId);
}

/** Filas de segregación registradas por el camión para un código. */
export async function fetchSegregationRows(codigo: string): Promise<BalanceRow[]> {
  const { data, error } = await supabase
    .from('registros_residuos')
    .select('tipificacion_id, tipo_material, peso_kg, estado_material, sector, created_at')
    .eq('tipo_registro', 'segregacion')
    .eq('codigo_segregacion', codigo)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data || []).map((row) => {
    const source = row as Record<string, unknown>;
    return {
      tipificacion_id: String(source.tipificacion_id || ''),
      material: normalizeMaterial(source.tipo_material),
      kg: Number(source.peso_kg) || 0,
      state: normalizeState(source.estado_material),
      sector: String(source.sector || ''),
      created_at: String(source.created_at || ''),
    };
  });
}

/**
 * Saldo del vecino. Si la cuenta todavía no tiene código vinculado devuelve
 * cifras de ejemplo marcadas como `demo` para que la sección sea comprensible.
 */
export async function loadCitizenBalance(profileId?: string): Promise<CitizenBalance> {
  const codigo = await resolveSegregationCode(profileId);
  if (!codigo) return { ...DEMO_BALANCE, source: 'demo' };
  const rows = await fetchSegregationRows(codigo);
  return balanceFromRows(codigo, rows, 'supabase');
}

/* ---------------------------------------------------------------------------
 * Datos de ejemplo: se muestran solo mientras la cuenta no está vinculada a un
 * código. Llevan el distintivo "Ejemplo" para no confundirlos con el saldo real.
 * ------------------------------------------------------------------------- */

const DEMO_ROWS: BalanceRow[] = [
  { tipificacion_id: 'demo-seg-1', material: 'plastico', kg: 3.4, state: 'limpio_seco', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-22T09:15:00-05:00' },
  { tipificacion_id: 'demo-seg-1', material: 'papel', kg: 2.1, state: 'limpio_seco', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-22T09:15:00-05:00' },
  { tipificacion_id: 'demo-seg-1', material: 'vidrio', kg: 1.8, state: 'limpio_seco', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-22T09:15:00-05:00' },
  { tipificacion_id: 'demo-seg-2', material: 'carton', kg: 5.2, state: 'limpio_seco', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-15T10:05:00-05:00' },
  { tipificacion_id: 'demo-seg-2', material: 'plastico', kg: 2.6, state: 'mezclado', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-15T10:05:00-05:00' },
  { tipificacion_id: 'demo-seg-3', material: 'metales', kg: 1.4, state: 'limpio_seco', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-08T08:40:00-05:00' },
  { tipificacion_id: 'demo-seg-3', material: 'papel', kg: 1.1, state: 'mezclado', sector: 'Cayhuayna · eje Universitaria', created_at: '2026-11-08T08:40:00-05:00' },
];

export const DEMO_BALANCE: CitizenBalance = balanceFromRows('ECO-SEG-0001', DEMO_ROWS, 'demo');

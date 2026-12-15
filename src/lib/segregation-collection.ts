import { pointsFor } from '@/lib/citizen-balance';
import { normalizeRouteId, realRouteById } from '@/lib/route-catalog';
import { isScannableSegregationEntry, type SegregationCode } from '@/lib/segregation';
import { supabase } from '@/lib/supabase';
import {
  MATERIAL_TYPES, normalizeMaterial,
  type MaterialState, type MaterialType, type WasteTypingRow,
} from '@/lib/waste-typing';

/**
 * Control de recolección del programa de segregación en origen.
 *
 * Cada vez que el conductor tipifica una entrega con `tipo_registro =
 * 'segregacion'`, las filas de `registros_residuos` quedan asociadas al DNI del
 * vecino (`codigo_segregacion`). Este módulo las agrupa por familia para que el
 * panel administrativo muestre cuánto recibe cada casa, con qué frecuencia y
 * qué materiales está separando.
 */

export type SegregationCollectionRow = {
  tipificacionId: string;
  /** DNI del vecino (u código ECO-SEG antiguo). */
  codigo: string;
  material: MaterialType;
  kg: number;
  state: MaterialState;
  sector: string;
  routeId: string;
  conductor: string;
  createdAt: string;
};

export type FamilyMaterialTotal = {
  id: MaterialType;
  label: string;
  kg: number;
  deliveries: number;
};

export type FamilyCollectionStatus = 'al_dia' | 'atencion' | 'sin_recojo';

export type FamilyCollection = {
  codigo: string;
  dni: string | null;
  titular: string;
  direccion: string;
  sector: string;
  zona: string | null;
  routeId: string | null;
  routeCode: string | null;
  activo: boolean;
  totalKg: number;
  deliveries: number;
  lastDelivery: string | null;
  daysSinceLast: number | null;
  averageKg: number;
  /** Eco-puntos provisionales acumulados por la familia. */
  points: number;
  cleanKg: number;
  mixedKg: number;
  contaminatedKg: number;
  cleanPct: number;
  byMaterial: FamilyMaterialTotal[];
  status: FamilyCollectionStatus;
};

export type SegregationCollectionSummary = {
  families: FamilyCollection[];
  /** Familias activas del padrón que aún no registran entregas en el periodo. */
  pendingFamilies: FamilyCollection[];
  totalKg: number;
  /** Eco-puntos provisionales acumulados por todas las familias. */
  totalPoints: number;
  deliveries: number;
  rows: number;
  activeFamilies: number;
  withoutCollection: number;
  averageKgPerFamily: number;
  byMaterial: FamilyMaterialTotal[];
};

export type CollectionPeriod = 7 | 30 | 90 | null;

/** Días sin recojo a partir de los cuales una familia requiere seguimiento. */
export const STALE_COLLECTION_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeCodigo(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

function normalizeState(value: unknown): MaterialState {
  return value === 'mezclado' || value === 'contaminado' ? value : 'limpio_seco';
}

function roundKg(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/** Convierte una fila de tipificación en una entrega de segregación. */
export function collectionRowFromTyping(row: WasteTypingRow): SegregationCollectionRow | null {
  if (row.tipo_registro !== 'segregacion') return null;
  const codigo = normalizeCodigo(row.codigo_segregacion);
  if (!codigo) return null;
  return {
    tipificacionId: row.tipificacion_id,
    codigo,
    material: row.material,
    kg: Number(row.kg) || 0,
    state: row.state,
    sector: row.sector,
    routeId: normalizeRouteId(row.ruta_id || ''),
    conductor: row.conductor_nombre,
    createdAt: row.created_at,
  };
}

/**
 * Historial completo de entregas de segregación (todas las rutas). El panel
 * administrativo puede leer las filas de todos los conductores.
 */
export async function fetchSegregationCollectionRows(): Promise<SegregationCollectionRow[]> {
  // PostgREST limita cada respuesta a `max-rows` (1000 en Supabase): se pagina
  // con `range` para no perder entregas cuando el historial supera ese tope.
  const PAGE = 1000;
  const MAX_ROWS = 10000;
  const data: Record<string, unknown>[] = [];
  let from = 0;
  while (from < MAX_ROWS) {
    const result = await supabase
      .from('registros_residuos')
      .select('id, tipificacion_id, conductor_nombre, ruta_id, sector, tipo_material, peso_kg, estado_material, tipo_registro, codigo_segregacion, created_at')
      .eq('tipo_registro', 'segregacion')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (result.error) throw result.error;
    if (!result.data || !result.data.length) break;
    data.push(...(result.data as Record<string, unknown>[]));
    from += result.data.length;
  }
  return data
    .map((row) => {
      const source = row as Record<string, unknown>;
      const codigo = normalizeCodigo(source.codigo_segregacion);
      if (!codigo) return null;
      return {
        tipificacionId: String(source.tipificacion_id || source.id || ''),
        codigo,
        material: normalizeMaterial(source.tipo_material),
        kg: Number(source.peso_kg) || 0,
        state: normalizeState(source.estado_material),
        sector: String(source.sector || ''),
        routeId: normalizeRouteId(String(source.ruta_id || '')),
        conductor: String(source.conductor_nombre || 'Conductor'),
        createdAt: String(source.created_at || ''),
      } satisfies SegregationCollectionRow;
    })
    .filter((row): row is SegregationCollectionRow => row !== null);
}

type Accumulator = {
  codigo: string;
  entry: SegregationCode | undefined;
  rowRouteId: string;
  rowSector: string;
  totalKg: number;
  deliveries: Set<string>;
  lastTime: number;
  lastDelivery: string | null;
  materials: Map<MaterialType, { kg: number; deliveries: Set<string> }>;
  cleanKg: number;
  mixedKg: number;
  contaminatedKg: number;
};

function uniqueRegistry(codes: SegregationCode[]): SegregationCode[] {
  const map = new Map<string, SegregationCode>();
  for (const entry of codes) {
    const key = entry.dni || entry.codigo;
    const previous = map.get(key);
    map.set(key, previous ? { ...previous, ...entry } : entry);
  }
  return Array.from(map.values());
}

function familyFrom(acc: Accumulator, now: number): FamilyCollection {
  const entry = acc.entry;
  const routeId = entry?.routeId ? normalizeRouteId(entry.routeId) : (acc.rowRouteId || null);
  const route = routeId ? realRouteById(routeId) : undefined;
  const lastTime = acc.lastDelivery ? new Date(acc.lastDelivery).getTime() : NaN;
  const daysSinceLast = Number.isFinite(lastTime) ? Math.max(0, Math.floor((now - lastTime) / DAY_MS)) : null;
  const deliveries = acc.deliveries.size;
  const byMaterial = MATERIAL_TYPES
    .map((type) => {
      const total = acc.materials.get(type.id);
      return {
        id: type.id,
        label: type.label,
        kg: roundKg(total?.kg ?? 0),
        deliveries: total?.deliveries.size ?? 0,
      };
    })
    .filter((item) => item.kg > 0)
    .sort((a, b) => b.kg - a.kg);
  const cleanPct = acc.totalKg > 0 ? Math.round((acc.cleanKg / acc.totalKg) * 100) : 0;
  const points = Math.round(
    pointsFor(acc.cleanKg, 'limpio_seco')
    + pointsFor(acc.mixedKg, 'mezclado')
    + pointsFor(acc.contaminatedKg, 'contaminado'),
  );
  const status: FamilyCollectionStatus = deliveries === 0
    ? 'sin_recojo'
    : daysSinceLast !== null && daysSinceLast > STALE_COLLECTION_DAYS
      ? 'atencion'
      : 'al_dia';
  return {
    codigo: acc.codigo,
    dni: entry?.dni || (/^\d{8}$/.test(acc.codigo) ? acc.codigo : null),
    titular: entry?.titular || 'Vecino no empadronado',
    direccion: entry?.direccion || entry?.sector || acc.rowSector || '',
    sector: entry?.sector || acc.rowSector || '',
    zona: entry?.zona ?? null,
    routeId,
    routeCode: route?.code ?? null,
    activo: entry?.activo !== false,
    totalKg: roundKg(acc.totalKg),
    deliveries,
    lastDelivery: acc.lastDelivery,
    daysSinceLast,
    averageKg: deliveries ? roundKg(acc.totalKg / deliveries) : 0,
    points,
    cleanKg: roundKg(acc.cleanKg),
    mixedKg: roundKg(acc.mixedKg),
    contaminatedKg: roundKg(acc.contaminatedKg),
    cleanPct,
    byMaterial,
    status,
  };
}

/** Familia activa del padrón que todavía no registra entregas en el periodo. */
function pendingFamilyFrom(entry: SegregationCode): FamilyCollection {
  const routeId = entry.routeId ? normalizeRouteId(entry.routeId) : null;
  const route = routeId ? realRouteById(routeId) : undefined;
  return {
    codigo: entry.codigo,
    dni: entry.dni || (/^\d{8}$/.test(entry.codigo) ? entry.codigo : null),
    titular: entry.titular || 'Sin nombre registrado',
    direccion: entry.direccion || entry.sector || '',
    sector: entry.sector || '',
    zona: entry.zona ?? null,
    routeId,
    routeCode: route?.code ?? null,
    activo: entry.activo !== false,
    totalKg: 0,
    deliveries: 0,
    lastDelivery: null,
    daysSinceLast: null,
    averageKg: 0,
    points: 0,
    cleanKg: 0,
    mixedKg: 0,
    contaminatedKg: 0,
    cleanPct: 0,
    byMaterial: [],
    status: 'sin_recojo',
  };
}

/**
 * Agrupa las entregas por DNI/familia. Es una función pura para poder probarla
 * y para reutilizarla en la exportación a Excel.
 */
export function summarizeFamilyCollections(
  rows: SegregationCollectionRow[],
  codes: SegregationCode[],
  options: {
    periodDays?: CollectionPeriod;
    now?: number;
    /** Inicio inclusivo del rango (ms). */
    from?: number | null;
    /** Fin exclusivo del rango (ms). */
    to?: number | null;
  } = {},
): SegregationCollectionSummary {
  const now = options.now ?? Date.now();
  const periodDays = options.periodDays ?? null;
  const from = options.from ?? (periodDays ? now - periodDays * DAY_MS : null);
  const to = options.to ?? null;
  const registry = uniqueRegistry(codes);
  const byCode = new Map<string, SegregationCode>();
  for (const entry of registry) {
    byCode.set(entry.codigo, entry);
    if (entry.dni) byCode.set(entry.dni, entry);
  }

  const accumulators = new Map<string, Accumulator>();
  let includedRows = 0;
  const globalDeliveries = new Set<string>();
  const globalMaterials = new Map<MaterialType, { kg: number; deliveries: Set<string> }>();

  for (const row of rows) {
    const time = new Date(row.createdAt).getTime();
    if (from !== null && (!Number.isFinite(time) || time < from)) continue;
    if (to !== null && (!Number.isFinite(time) || time >= to)) continue;
    includedRows += 1;
    globalDeliveries.add(row.tipificacionId);
    const material = globalMaterials.get(row.material) ?? { kg: 0, deliveries: new Set<string>() };
    material.kg += row.kg;
    material.deliveries.add(row.tipificacionId);
    globalMaterials.set(row.material, material);

    let acc = accumulators.get(row.codigo);
    if (!acc) {
      acc = {
        codigo: row.codigo,
        entry: byCode.get(row.codigo),
        rowRouteId: row.routeId,
        rowSector: row.sector,
        totalKg: 0,
        deliveries: new Set<string>(),
        lastTime: 0,
        lastDelivery: null,
        materials: new Map(),
        cleanKg: 0,
        mixedKg: 0,
        contaminatedKg: 0,
      };
      accumulators.set(row.codigo, acc);
    }
    acc.totalKg += row.kg;
    acc.deliveries.add(row.tipificacionId);
    if (Number.isFinite(time) && time >= acc.lastTime) {
      acc.lastTime = time;
      acc.lastDelivery = row.createdAt;
      if (row.routeId) acc.rowRouteId = row.routeId;
    }
    const materialTotal = acc.materials.get(row.material) ?? { kg: 0, deliveries: new Set<string>() };
    materialTotal.kg += row.kg;
    materialTotal.deliveries.add(row.tipificacionId);
    acc.materials.set(row.material, materialTotal);
    if (row.state === 'limpio_seco') acc.cleanKg += row.kg;
    else if (row.state === 'mezclado') acc.mixedKg += row.kg;
    else acc.contaminatedKg += row.kg;
  }

  const families = Array.from(accumulators.values())
    .map((acc) => familyFrom(acc, now))
    .sort((a, b) => b.totalKg - a.totalKg || b.deliveries - a.deliveries);

  const collected = new Set(families.map((family) => family.dni || family.codigo));
  const activeRegistry = registry.filter((entry) => entry.activo && isScannableSegregationEntry(entry));
  const pendingFamilies = activeRegistry
    .filter((entry) => !collected.has(entry.dni || entry.codigo))
    .map(pendingFamilyFrom)
    .sort((a, b) => (a.routeCode || '').localeCompare(b.routeCode || '')
      || a.titular.localeCompare(b.titular, 'es'));
  const withoutCollection = pendingFamilies.length;
  const totalKg = roundKg(families.reduce((sum, family) => sum + family.totalKg, 0));
  const totalPoints = families.reduce((sum, family) => sum + family.points, 0);
  const byMaterial = MATERIAL_TYPES
    .map((type) => {
      const total = globalMaterials.get(type.id);
      return {
        id: type.id,
        label: type.label,
        kg: roundKg(total?.kg ?? 0),
        deliveries: total?.deliveries.size ?? 0,
      };
    })
    .filter((item) => item.kg > 0)
    .sort((a, b) => b.kg - a.kg);

  return {
    families,
    pendingFamilies,
    totalKg,
    totalPoints,
    deliveries: globalDeliveries.size,
    rows: includedRows,
    activeFamilies: activeRegistry.length,
    withoutCollection,
    averageKgPerFamily: families.length ? roundKg(totalKg / families.length) : 0,
    byMaterial,
  };
}

/* ---------------------------------------------------------------------------
 * Datos de ejemplo: solo se muestran cuando la consulta falla porque la tabla
 * todavía no existe en Supabase. Sirven para explicar el control sin confundir
 * las cifras con entregas reales.
 * ------------------------------------------------------------------------- */

const DEMO_FAMILIES: { codigo: string; entries: number[]; materials: [MaterialType, number, MaterialState][] }[] = [
  {
    codigo: '22642141',
    entries: [1, 8, 15, 22, 29],
    materials: [['plastico_pet', 4.6, 'limpio_seco'], ['carton_a', 3.2, 'limpio_seco'], ['botella_vidrio', 2.4, 'limpio_seco']],
  },
  {
    codigo: '72259531',
    entries: [2, 9, 16, 23],
    materials: [['carton_b', 5.1, 'limpio_seco'], ['papel_mixto', 2.2, 'mezclado'], ['chatarra', 1.6, 'limpio_seco']],
  },
  {
    codigo: '22511903',
    entries: [3, 10, 17, 31],
    materials: [['plastico_pet', 3.8, 'limpio_seco'], ['botella_plastico', 2.9, 'mezclado'], ['latas_entera', 1.4, 'limpio_seco']],
  },
  {
    codigo: '22498047',
    entries: [4, 18],
    materials: [['carton_a', 2.6, 'contaminado'], ['papel_mixto', 1.9, 'mezclado']],
  },
  {
    codigo: '45885730',
    entries: [5, 12, 19],
    materials: [['tetrapack', 3.3, 'limpio_seco'], ['latillas_chicas', 2.1, 'limpio_seco'], ['recipiente_aluminio', 1.2, 'limpio_seco']],
  },
  {
    codigo: '44137453',
    entries: [6, 13, 20, 27],
    materials: [['papel_blanco', 4.4, 'limpio_seco'], ['plastico_pet', 2.8, 'limpio_seco'], ['fil_color', 1.1, 'mezclado']],
  },
  {
    codigo: '40553634',
    entries: [7, 21],
    materials: [['chatarra', 4.9, 'limpio_seco'], ['fierro_alambres', 2.3, 'limpio_seco'], ['cobre', 0.9, 'limpio_seco']],
  },
  {
    codigo: '22660462',
    entries: [11, 25, 33],
    materials: [['botella_vidrio', 3.7, 'limpio_seco'], ['carton_a', 2.5, 'limpio_seco'], ['papel_mixto', 1.6, 'contaminado']],
  },
];

/** Entregas ficticias de las últimas semanas, para el aviso de demostración. */
export function demoSegregationCollectionRows(now = Date.now()): SegregationCollectionRow[] {
  const rows: SegregationCollectionRow[] = [];
  DEMO_FAMILIES.forEach((family, familyIndex) => {
    family.entries.forEach((daysAgo, entryIndex) => {
      const routeId = `ruta-${(familyIndex % 6) + 1}`;
      family.materials.forEach(([material, kg, state], materialIndex) => {
        rows.push({
          tipificacionId: `demo-seg-${familyIndex + 1}-${entryIndex + 1}`,
          codigo: family.codigo,
          material,
          kg: Math.round((kg + entryIndex * 0.35 + materialIndex * 0.2) * 100) / 100,
          state,
          sector: '',
          routeId,
          conductor: 'Conductor de demostración',
          createdAt: new Date(now - daysAgo * DAY_MS).toISOString(),
        });
      });
    });
  });
  return rows;
}

/** Etiqueta corta para el estado del control por familia. */
export function collectionStatusLabel(status: FamilyCollectionStatus): string {
  if (status === 'atencion') return 'Sin recojo reciente';
  if (status === 'sin_recojo') return 'Sin recolección';
  return 'Al día';
}

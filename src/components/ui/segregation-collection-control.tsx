import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { formatKg, formatRecordDate } from '@/lib/field-records';
import { formatTons } from '@/lib/analytics';
import { REAL_ROUTES } from '@/lib/route-catalog';
import { loadSegregationRegistry, type SegregationCode } from '@/lib/segregation';
import {
  collectionStatusLabel, demoSegregationCollectionRows, fetchSegregationCollectionRows,
  STALE_COLLECTION_DAYS, summarizeFamilyCollections,
  type CollectionPeriod, type FamilyCollection, type FamilyCollectionStatus,
  type SegregationCollectionRow,
} from '@/lib/segregation-collection';
import { materialColor } from '@/lib/waste-typing';
import { useRemoteData } from '@/hooks/use-remote-data';

type CollectionData = {
  codes: SegregationCode[];
  rows: SegregationCollectionRow[];
  demo: boolean;
};

async function loadCollectionData(): Promise<CollectionData> {
  const registry = await loadSegregationRegistry();
  try {
    return { codes: registry.codes, rows: await fetchSegregationCollectionRows(), demo: false };
  } catch {
    // La tabla de tipificación aún no existe o no es accesible: mostramos un
    // ejemplo marcado como demostración para explicar el control.
    return { codes: registry.codes, rows: demoSegregationCollectionRows(), demo: true };
  }
}

const PERIODS: { label: string; days: CollectionPeriod }[] = [
  { label: '7 días', days: 7 },
  { label: '30 días', days: 30 },
  { label: '90 días', days: 90 },
  { label: 'Todo', days: null },
];

const ROUTE_FILTERS = ['Todas', ...REAL_ROUTES.map((route) => route.code)];
const STATUS_FILTERS = ['Todas', 'Al día', 'Requieren atención', 'Sin recolección'];
const PAGE_SIZE = 12;

function statusTone(status: FamilyCollectionStatus): 'green' | 'amber' | 'gray' {
  if (status === 'atencion') return 'amber';
  if (status === 'sin_recojo') return 'gray';
  return 'green';
}

function daysAgoLabel(days: number | null): string {
  if (days === null) return 'sin entregas';
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

function FamilyCard({ family }: { family: FamilyCollection }) {
  return <Card style={styles.familyCard}>
    <View style={styles.familyHead}>
      <View style={styles.familyIcon}><Text style={styles.familyEmoji}>🏠</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={styles.familyMeta}>
          <Text style={styles.familyCode}>{family.dni ? `DNI ${family.dni}` : family.codigo}</Text>
          {family.routeCode ? <Badge tone="blue">{family.routeCode}</Badge> : null}
          {family.zona ? <Badge tone="gray">Zona {family.zona}</Badge> : null}
          {!family.activo ? <Badge tone="gray">Baja</Badge> : null}
        </View>
        <Text type="smallBold">{family.titular}</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>
          {family.direccion || family.sector || 'Sin dirección registrada'}
        </Text>
      </View>
      <Badge tone={statusTone(family.status)} dot>{collectionStatusLabel(family.status)}</Badge>
    </View>

    <View style={styles.metrics}>
      <View style={styles.metric}>
        <Text style={styles.metricValue}>{formatTons(family.totalKg)}</Text>
        <Text style={styles.metricLabel}>acumulado · {formatKg(family.totalKg)} kg</Text>
      </View>
      <View style={styles.metric}>
        <Text style={styles.metricValue}>{family.deliveries}</Text>
        <Text style={styles.metricLabel}>entregas</Text>
      </View>
      <View style={styles.metric}>
        <Text style={styles.metricValue}>{family.lastDelivery ? formatRecordDate(family.lastDelivery) : '—'}</Text>
        <Text style={styles.metricLabel}>último recojo · {daysAgoLabel(family.daysSinceLast)}</Text>
      </View>
    </View>

    <View style={styles.materials}>
      {family.byMaterial.slice(0, 6).map((item) => <View key={item.id} style={styles.materialChip}>
        <View style={[styles.materialDot, { backgroundColor: materialColor(item.id) }]} />
        <Text type="small" style={styles.materialName} numberOfLines={1}>{item.label}</Text>
        <Text type="smallBold" style={styles.materialKg}>{formatKg(item.kg)} kg</Text>
      </View>)}
      {family.byMaterial.length > 6
        ? <Badge tone="gray">+{family.byMaterial.length - 6} materiales</Badge>
        : null}
    </View>

    {family.deliveries ? <View style={styles.familyFoot}>
      <Text type="small" themeColor="textSecondary">
        Calidad: {family.cleanPct}% limpio y seco
      </Text>
      <Text type="small" themeColor="textSecondary">
        Promedio {formatKg(family.averageKg)} kg por entrega
      </Text>
    </View> : <Text type="small" themeColor="textSecondary">
      Aún no registra entregas de segregación en este periodo.
    </Text>}
  </Card>;
}

/**
 * Control de recolección por familia del programa de segregación.
 *
 * Se alimenta de las tipificaciones guardadas con `tipo_registro =
 * 'segregacion'` y las cruza con el padrón por DNI para mostrar el titular, su
 * dirección y la ruta que lo atiende. Muestra el acumulado total en toneladas y
 * el acumulado de cada vecino empadronado (incluidos los que aún están en cero),
 * con búsqueda, periodo, filtro por ruta y alerta de vecinos sin recojo.
 */
export function SegregationCollectionControl() {
  const { data, loading, error, refresh } = useRemoteData(loadCollectionData, {
    codes: [] as SegregationCode[], rows: [] as SegregationCollectionRow[], demo: false,
  });
  const [period, setPeriod] = useState<CollectionPeriod>(null);
  const [route, setRoute] = useState('Todas');
  const [status, setStatus] = useState('Todas');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  const summary = useMemo(
    () => summarizeFamilyCollections(data.rows, data.codes, { periodDays: period }),
    [data.rows, data.codes, period],
  );

  /** Todos los vecinos: los que ya entregaron, ordenados por toneladas, y los empadronados en cero. */
  const allFamilies = useMemo(
    () => [...summary.families, ...summary.pendingFamilies]
      .sort((a, b) => b.totalKg - a.totalKg || a.titular.localeCompare(b.titular, 'es')),
    [summary.families, summary.pendingFamilies],
  );

  const query = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const base = status === 'Sin recolección' ? summary.pendingFamilies : allFamilies;
    return base.filter((family) => {
      if (route !== 'Todas' && family.routeCode !== route) return false;
      if (status === 'Al día' && family.status !== 'al_dia') return false;
      if (status === 'Requieren atención' && family.status !== 'atencion') return false;
      if (!query) return true;
      return [family.titular, family.dni, family.codigo, family.direccion, family.sector, family.routeCode, family.zona]
        .some((value) => (value || '').toLowerCase().includes(query));
    });
  }, [summary.pendingFamilies, allFamilies, status, route, query]);

  const shown = visible.slice(0, limit);
  const statusFilters = data.demo
    ? STATUS_FILTERS.filter((item) => item !== 'Sin recolección')
    : STATUS_FILTERS;
  const totalInView = status === 'Sin recolección' ? summary.pendingFamilies.length : allFamilies.length;
  const maxMaterialKg = Math.max(1, ...summary.byMaterial.map((item) => item.kg));

  const resetLimit = () => setLimit(PAGE_SIZE);

  if (loading) return <Card style={styles.loadingCard}>
    <ActivityIndicator color={UI.primary} />
    <Text type="small" themeColor="textSecondary">Cruzando las entregas con el padrón de segregación…</Text>
  </Card>;

  if (error) return <Notice error>No se pudo cargar el control de recolección por familia. Verifica tu conexión e inténtalo otra vez.</Notice>;

  return <>
    {data.demo ? <Notice>
      Datos de demostración: la tabla de tipificación todavía no está disponible en Supabase. Los vecinos y las toneladas que ves son un ejemplo del control que se mostrará con las entregas reales que registren los conductores.
    </Notice> : null}
    {!data.demo && !summary.families.length ? <Notice>
      Aún no hay entregas de segregación registradas. Cuando el conductor escanee el DNI de un vecino y tipifique su material, el vecino aparecerá aquí con sus toneladas, kilos y fechas de recojo.
    </Notice> : null}

    <View style={styles.stats}>
      <Stat value={formatTons(summary.totalKg)} label={period ? `toneladas en ${period} días` : 'toneladas acumuladas'} icon="⚖️" />
      <Stat value={`${formatKg(summary.totalKg)} kg`} label="acumulado total" icon="♻️" />
      <Stat value={summary.families.length} label="vecinos con entregas" icon="🏠" />
      <Stat value={summary.deliveries} label="entregas registradas" icon="🚛" />
      <Stat value={`${formatKg(summary.averageKgPerFamily)} kg`} label="promedio por vecino" icon="📊" />
    </View>

    {!data.demo && summary.withoutCollection ? <>
      <Notice>
        {summary.withoutCollection} vecino(s) activo(s) con DNI del padrón aún no registran entregas en el periodo seleccionado. Puedes revisarlos para coordinar su visita.
      </Notice>
      <AppButton compact variant="outline"
        title={`Ver ${summary.withoutCollection} vecino(s) sin recolección`}
        onPress={() => { setStatus('Sin recolección'); resetLimit(); }} />
    </> : null}

    {summary.byMaterial.length ? <>
      <SectionTitle action={<Badge tone="green">{summary.byMaterial.length} materiales</Badge>}>
        Materiales recolectados
      </SectionTitle>
      <Card>
        {summary.byMaterial.slice(0, 8).map((item) => <View key={item.id} style={styles.barRow}>
          <View style={styles.barHead}>
            <View style={styles.materialLabel}>
              <View style={[styles.materialDot, { backgroundColor: materialColor(item.id) }]} />
              <Text type="smallBold">{item.label}</Text>
            </View>
            <Text type="small" themeColor="textSecondary">
              {formatKg(item.kg)} kg · {item.deliveries} entrega(s)
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, {
              width: `${Math.max(2, Math.round(item.kg / maxMaterialKg * 100))}%`,
              backgroundColor: materialColor(item.id),
            }]} />
          </View>
        </View>)}
      </Card>
    </> : null}

    <SectionTitle action={<Badge tone="gray">{visible.length} de {totalInView}</Badge>}>
      {status === 'Sin recolección' ? 'Vecinos sin recolección' : 'Acumulado por vecino empadronado'}
    </SectionTitle>

    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <SearchBar value={search} onChangeText={(value) => { setSearch(value); resetLimit(); }}
          placeholder="Buscar por DNI, familia, dirección o ruta" />
      </View>
      <Chips values={PERIODS.map((item) => item.label)} value={period ? `${period} días` : 'Todo'}
        onChange={(label) => {
          setPeriod(PERIODS.find((item) => item.label === label)?.days ?? null);
          resetLimit();
        }} />
    </View>
    <View style={styles.tools}>
      <Chips values={ROUTE_FILTERS} value={route}
        onChange={(value) => { setRoute(value); resetLimit(); }} />
      <Chips values={statusFilters} value={status}
        onChange={(value) => { setStatus(value); resetLimit(); }} />
    </View>

    {shown.length
      ? shown.map((family) => <FamilyCard key={family.dni || family.codigo} family={family} />)
      : <EmptyState icon="🏠" title="Sin vecinos en esta vista"
        description={status === 'Sin recolección'
          ? (summary.pendingFamilies.length
            ? 'Ningún vecino coincide con la búsqueda o los filtros.'
            : 'Todos los vecinos activos del padrón ya registran entregas en este periodo.')
          : summary.families.length
            ? 'Ningún vecino coincide con la búsqueda o los filtros. Prueba con otro periodo o ruta.'
            : 'Cuando se registren entregas de segregación, aquí verás las toneladas acumuladas de cada vecino empadronado.'} />}

    {visible.length > shown.length ? <AppButton variant="secondary"
      title={`Ver más vecinos (${visible.length - shown.length} restantes)`}
      onPress={() => setLimit((current) => current + PAGE_SIZE)} /> : null}

    <View style={styles.footerRow}>
      <Text type="small" themeColor="textSecondary">
        Un vecino pasa a “Sin recojo reciente” cuando acumula más de {STALE_COLLECTION_DAYS} días sin una entrega registrada.
      </Text>
      <AppButton secondary title="Actualizar recolección" disabled={loading} onPress={refresh} />
    </View>
  </>;
}

const styles = StyleSheet.create({
  loadingCard: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  barRow: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  materialLabel: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: UI.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },

  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  searchWrap: { flex: 1, minWidth: 240 },

  familyCard: { gap: 12 },
  familyHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  familyIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  familyEmoji: { fontSize: 20, lineHeight: 26 },
  familyMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  familyCode: { color: UI.primaryDark, fontSize: 13, lineHeight: 18, fontWeight: '800', letterSpacing: 0.4 },

  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 10 },
  metric: { flex: 1, minWidth: 120, gap: 1 },
  metricValue: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  metricLabel: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },

  materials: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  materialChip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 210, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9 },
  materialDot: { width: 7, height: 7, borderRadius: 4 },
  materialName: { color: UI.ink, flexShrink: 1 },
  materialKg: { color: UI.primaryDark, fontSize: 11.5 },

  familyFoot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  footerRow: { gap: 10 },
});

import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, Notice, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { formatPoints } from '@/lib/citizen-balance';
import { formatKg } from '@/lib/field-records';
import { formatTons } from '@/lib/analytics';
import { loadSegregationRegistry, type SegregationCode } from '@/lib/segregation';
import {
  demoSegregationCollectionRows, fetchSegregationCollectionRows, summarizeFamilyCollections,
  type CollectionPeriod, type SegregationCollectionRow,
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

/**
 * Resumen de recolección del programa de segregación.
 *
 * Se alimenta de las tipificaciones guardadas con `tipo_registro =
 * 'segregacion'` y muestra el acumulado total en toneladas, kilos y eco-puntos,
 * además del desglose por material. El detalle por vecino se muestra en el
 * padrón (`SegregationRegistry`), donde cada tarjeta suma sus kg y eco-puntos.
 */
export function SegregationCollectionControl({ from = null, to = null, showPeriodFilter = true }: {
  /** Inicio inclusivo del rango (ms). */
  from?: number | null;
  /** Fin exclusivo del rango (ms). */
  to?: number | null;
  /** En el Dashboard el rango lo controla el selector compartido. */
  showPeriodFilter?: boolean;
} = {}) {
  const { data, loading, error, refresh } = useRemoteData(loadCollectionData, {
    codes: [] as SegregationCode[], rows: [] as SegregationCollectionRow[], demo: false,
  });
  const [period, setPeriod] = useState<CollectionPeriod>(null);
  const rangeActive = from !== null || to !== null;

  const summary = useMemo(
    () => summarizeFamilyCollections(data.rows, data.codes, {
      periodDays: rangeActive ? null : period,
      from,
      to,
    }),
    [data.rows, data.codes, period, from, to, rangeActive],
  );

  const maxMaterialKg = Math.max(1, ...summary.byMaterial.map((item) => item.kg));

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
      Aún no hay entregas de segregación registradas. Cuando el conductor escanee el DNI de un vecino y tipifique su material, el vecino aparecerá aquí con sus toneladas, kilos y eco-puntos.
    </Notice> : null}

    <View style={styles.tools}>
      {showPeriodFilter ? <Chips values={PERIODS.map((item) => item.label)} value={period ? `${period} días` : 'Todo'}
        onChange={(label) => setPeriod(PERIODS.find((item) => item.label === label)?.days ?? null)} /> : null}
      <AppButton compact variant="secondary" title="Actualizar recolección" disabled={loading} onPress={refresh} />
    </View>

    <View style={styles.stats}>
      <Stat value={formatTons(summary.totalKg)} label={rangeActive
        ? 'toneladas en el rango'
        : period ? `toneladas en ${period} días` : 'toneladas acumuladas'} icon="⚖️" />
      <Stat value={`${formatKg(summary.totalKg)} kg`} label="acumulado total" icon="♻️" />
      <Stat value={formatPoints(summary.totalPoints)} label="eco-puntos" icon="⭐" />
      <Stat value={summary.families.length} label="vecinos con entregas" icon="🏠" />
      <Stat value={summary.deliveries} label="entregas registradas" icon="🚛" />
      <Stat value={`${formatKg(summary.averageKgPerFamily)} kg`} label="promedio por vecino" icon="📊" />
    </View>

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

    <Text type="small" themeColor="textSecondary">
      El detalle de kilos, eco-puntos y entregas de cada vecino está en “Vecinos empadronados”, más abajo.
    </Text>
  </>;
}

const styles = StyleSheet.create({
  loadingCard: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  barRow: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  materialLabel: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  materialDot: { width: 7, height: 7, borderRadius: 4 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: UI.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },

  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});

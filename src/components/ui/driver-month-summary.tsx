import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card } from '@/components/ui/app-ui';
import { UI, softShadow } from '@/constants/theme';
import { formatKg, formatRecordDate } from '@/lib/field-records';
import {
  EMPTY_DRIVER_ACTIVITY, loadDriverActivity, monthLabel, shiftMonth, summarizeDriverMonth,
  type DriverActivity, type DriverActivityItem, type DriverActivityItemKind, type DriverMonthSummary,
} from '@/lib/driver-monthly';
import { useSession } from '@/lib/session';

/**
 * Resumen mensual del conductor: kg controlados, registros, incidencias y
 * usuarios atendidos. Se carga al abrir la pantalla y al volver de cualquier
 * módulo, así el conductor ve su avance apenas entra a la app.
 */

const KIND_META: Record<DriverActivityItemKind, { icon: string; tint: string; label: string }> = {
  campo: { icon: '📝', tint: UI.tint, label: 'Registro en campo' },
  pesaje: { icon: '⚖️', tint: UI.tint, label: 'Pesaje' },
  tipificacion: { icon: '♻️', tint: UI.tint, label: 'Tipificación' },
  incidencia: { icon: '⚠️', tint: UI.accentTint, label: 'Incidencia' },
};

/** Selector de mes: ‹ mes anterior · etiqueta · mes siguiente ›, sin pasar del actual. */
export function MonthSwitcher({ month, offset, onChange }: {
  month: Date; offset: number; onChange: (offset: number) => void;
}) {
  return <View style={styles.monthRow}>
    <Pressable accessibilityRole="button" accessibilityLabel="Mes anterior" hitSlop={6}
      onPress={() => onChange(offset - 1)}
      style={({ pressed }) => [styles.monthButton, pressed && styles.pressed]}>
      <Text style={styles.monthArrow}>‹</Text>
    </Pressable>
    <View style={styles.monthCenter}>
      <Text style={styles.monthText}>{monthLabel(month)}</Text>
      {offset !== 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Volver al mes actual"
        hitSlop={6} onPress={() => onChange(0)}>
        <Text style={styles.monthToday}>Mes actual</Text>
      </Pressable> : <Text style={styles.monthHint}>Mes en curso</Text>}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Mes siguiente" hitSlop={6}
      disabled={offset >= 0} accessibilityState={{ disabled: offset >= 0 }}
      onPress={() => onChange(Math.min(0, offset + 1))}
      style={({ pressed }) => [styles.monthButton, offset >= 0 && styles.monthButtonDisabled, pressed && styles.pressed]}>
      <Text style={[styles.monthArrow, offset >= 0 && styles.monthArrowDisabled]}>›</Text>
    </Pressable>
  </View>;
}

/** Cuatro indicadores del mes en una grilla de dos columnas. */
export function DriverMonthStats({ summary }: { summary: DriverMonthSummary }) {
  return <View style={styles.grid}>
    <View style={[styles.metric, styles.metricHighlight]}>
      <Text style={styles.metricIcon}>⚖️</Text>
      <Text style={styles.metricValue}>{formatKg(summary.kg)} kg</Text>
      <Text style={styles.metricLabel}>kg controlados</Text>
    </View>
    <View style={styles.metric}>
      <Text style={styles.metricIcon}>📋</Text>
      <Text style={styles.metricValue}>{summary.records}</Text>
      <Text style={styles.metricLabel}>registros</Text>
    </View>
    <View style={styles.metric}>
      <Text style={styles.metricIcon}>⚠️</Text>
      <Text style={styles.metricValue}>{summary.incidents}</Text>
      <Text style={styles.metricLabel}>incidencias</Text>
    </View>
    <View style={styles.metric}>
      <Text style={styles.metricIcon}>👥</Text>
      <Text style={styles.metricValue}>{summary.citizens}</Text>
      <Text style={styles.metricLabel}>usuarios atendidos</Text>
    </View>
  </View>;
}

/** Fila de una actividad (registro, pesaje, tipificación o incidencia). */
export function ActivityRow({ item }: { item: DriverActivityItem }) {
  const meta = KIND_META[item.kind];
  return <View style={styles.activityRow}>
    <View style={[styles.activityIcon, { backgroundColor: meta.tint }]}>
      <Text style={styles.activityEmoji}>{meta.icon}</Text>
    </View>
    <View style={styles.activityBody}>
      <Text type="smallBold" numberOfLines={1}>{item.title}</Text>
      <Text style={styles.activityDetail} numberOfLines={2}>{item.detail}</Text>
    </View>
    <View style={styles.activityEnd}>
      {item.hasKg ? <Text style={styles.activityKg}>{formatKg(item.kg)} kg</Text> : null}
      <Text style={styles.activityDate}>{formatRecordDate(item.at)}</Text>
    </View>
  </View>;
}

function SplitRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return <View style={styles.splitRow}>
    <Text style={styles.splitIcon}>{icon}</Text>
    <Text type="small" style={styles.splitLabel} numberOfLines={1}>{label}</Text>
    <Text style={styles.splitValue} numberOfLines={1}>{value}</Text>
  </View>;
}

/** Tarjeta que abre la pantalla del conductor con el control del mes. */
export function DriverMonthSummaryCard() {
  const { profile } = useSession();
  const conductorId = profile?.id;
  const [activity, setActivity] = useState<DriverActivity>(EMPTY_DRIVER_ACTIVITY);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);

  // Carga al abrir la pantalla, al volver de otro módulo y con el botón ↻.
  const refresh = useCallback(() => {
    if (!conductorId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    void loadDriverActivity(conductorId)
      .then((next) => { if (active) setActivity(next); })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [conductorId]);
  useFocusEffect(refresh);

  const month = useMemo(() => shiftMonth(new Date(), offset), [offset]);
  const { summary, items } = useMemo(() => summarizeDriverMonth(activity, month), [activity, month]);

  return <Card style={styles.card}>
    <View style={styles.head}>
      <View style={styles.headIcon}><Text style={styles.headEmoji}>📊</Text></View>
      <View style={styles.headText}>
        <Badge tone="green" dot>Control del mes</Badge>
        <Text type="subtitle">Tu registro del mes</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Actualizar control del mes" hitSlop={8}
        onPress={refresh}
        style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}>
        <Text style={styles.refreshIcon}>↻</Text>
      </Pressable>
    </View>

    <MonthSwitcher month={month} offset={offset} onChange={setOffset} />
    <DriverMonthStats summary={summary} />

    <View style={styles.splits}>
      <SplitRow icon="📝" label="Registro en campo"
        value={`${formatKg(summary.fieldKg)} kg · ${summary.fieldRecords} reg.`} />
      <SplitRow icon="♻️" label="Tipificación"
        value={`${formatKg(summary.typingKg)} kg · ${summary.typingStops} parada(s)`} />
      <SplitRow icon="⚖️" label="Control de pesaje"
        value={`${formatKg(summary.weighingKg)} kg · ${summary.weighings} pesaje(s)`} />
    </View>

    <Text style={styles.note}>
      {`Incidencias: ${summary.fieldIncidents} en ruta y ${summary.reportedIncidents} reporte(s) enviado(s).`}
    </Text>

    {loading && !items.length ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando control del mes" /> : null}
    {!loading && items.length ? <View style={styles.latest}>
      <Text style={styles.latestTitle}>Últimos movimientos</Text>
      {items.slice(0, 2).map((item) => <ActivityRow key={item.id} item={item} />)}
    </View> : null}
    {!loading && !items.length ? <Text style={styles.note}>
      Aún no hay actividad en este mes. Tus registros de tipificación, pesaje y campo aparecerán aquí.
    </Text> : null}

    {summary.pending ? <Badge tone="amber" dot>
      {`${summary.pending} registro(s) por sincronizar`}
    </Badge> : null}
    {summary.incomplete ? <Text style={styles.note}>
      Sin conexión con Supabase: se muestran los registros guardados en este dispositivo.
    </Text> : null}

    <AppButton icon="→" title="Ver detalle del mes" onPress={() => router.push('/driver-month')} />
  </Card>;
}

const styles = StyleSheet.create({
  card: { gap: 12, backgroundColor: '#FFFFFF' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  headIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  headEmoji: { fontSize: 23, lineHeight: 29 },
  headText: { flex: 1, minWidth: 0, gap: 3 },
  refresh: { width: 38, height: 38, borderRadius: 13, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  refreshIcon: { fontSize: 18, lineHeight: 22, color: UI.primaryDark, fontWeight: '800' },

  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 6 },
  monthButton: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...softShadow },
  monthButtonDisabled: { opacity: 0.4, shadowOpacity: 0, elevation: 0 },
  monthArrow: { fontSize: 21, lineHeight: 25, color: UI.primaryDark, fontWeight: '800' },
  monthArrowDisabled: { color: UI.muted },
  monthCenter: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  monthText: { color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  monthToday: { color: UI.primary, fontSize: 10.5, lineHeight: 14, fontWeight: '800' },
  monthHint: { color: UI.muted, fontSize: 10.5, lineHeight: 14, fontWeight: '600' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: '45%', minWidth: 128, backgroundColor: UI.input, borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 12, gap: 1 },
  metricHighlight: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  metricIcon: { fontSize: 16, lineHeight: 22 },
  metricValue: { color: UI.ink, fontSize: 21, lineHeight: 27, fontWeight: '800', letterSpacing: -0.5 },
  metricLabel: { color: UI.muted, fontSize: 11, lineHeight: 15, fontWeight: '600' },

  splits: { gap: 2 },
  splitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 6 },
  splitIcon: { fontSize: 14, lineHeight: 19 },
  splitLabel: { flex: 1, minWidth: 0, color: '#40536B', fontSize: 12, lineHeight: 17 },
  splitValue: { color: UI.ink, fontSize: 11.5, lineHeight: 16, fontWeight: '700', textAlign: 'right' },

  note: { color: UI.muted, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  latest: { gap: 8, paddingTop: 2 },
  latestTitle: { color: '#40536B', fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },

  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 9 },
  activityIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  activityEmoji: { fontSize: 16, lineHeight: 22 },
  activityBody: { flex: 1, minWidth: 0, gap: 1 },
  activityDetail: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '500' },
  activityEnd: { alignItems: 'flex-end', gap: 1 },
  activityKg: { color: UI.primaryDark, fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  activityDate: { color: UI.muted, fontSize: 9.5, lineHeight: 14, fontWeight: '600' },

  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});

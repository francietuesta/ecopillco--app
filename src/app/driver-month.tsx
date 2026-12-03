import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { ActivityRow, DriverMonthStats, MonthSwitcher } from '@/components/ui/driver-month-summary';
import { UI } from '@/constants/theme';
import {
  EMPTY_DRIVER_ACTIVITY, loadDriverActivity, monthLabel, shiftMonth, summarizeDriverMonth,
  type DriverActivity,
} from '@/lib/driver-monthly';
import { useSession } from '@/lib/session';

/**
 * Registro mensual completo del conductor: totales del mes y la lista
 * cronológica de todo lo registrado (campo, pesaje, tipificación e
 * incidentes), con navegación entre meses.
 */
export default function DriverMonthScreen() {
  const { profile } = useSession();
  const conductorId = profile?.id;
  const [activity, setActivity] = useState<DriverActivity>(EMPTY_DRIVER_ACTIVITY);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);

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

  return <AppScreen title="Control del mes" subtitle="EcoPillco · Conductor">
    <MonthSwitcher month={month} offset={offset} onChange={setOffset} />
    <DriverMonthStats summary={summary} />

    <Card style={styles.breakdown}>
      <Text type="smallBold">De dónde sale cada cifra</Text>
      <BreakdownRow icon="📝" label="Registro operativo en campo"
        detail={`${summary.fieldRecords} registro(s)`} kg={summary.fieldKg} />
      <BreakdownRow icon="♻️" label="Tipificación de residuos"
        detail={`${summary.typingStops} parada(s)`} kg={summary.typingKg} />
      <BreakdownRow icon="⚖️" label="Control de pesaje"
        detail={`${summary.weighings} pesaje(s)`} kg={summary.weighingKg} />
      <View style={styles.noteBox}>
        <Text type="small" themeColor="textSecondary">
          Incidencias: {summary.fieldIncidents} durante la ruta y {summary.reportedIncidents} reporte(s)
          de incidentes enviados a la municipalidad.
        </Text>
        <Text type="small" themeColor="textSecondary">
          Usuarios atendidos: se cuentan DNI distintos del registro en campo, de las segregaciones y
          de los usuarios asociados a tus pesajes.
        </Text>
      </View>
    </Card>

    {summary.pending ? <Notice>{summary.pending} registro(s) guardado(s) en este dispositivo, pendiente(s) de sincronizar con Supabase.</Notice> : null}
    {summary.incomplete ? <Notice error>Algunos módulos no respondieron. Se muestran los registros guardados en este equipo; vuelve a intentar cuando recuperes la conexión.</Notice> : null}

    <SectionTitle action={<Badge tone="gray" dot>{items.length}</Badge>}>
      {`Actividad de ${monthLabel(month).toLowerCase()}`}
    </SectionTitle>

    {loading && !items.length ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando la actividad del mes" />
      : items.length
        ? items.map((item) => <ActivityRow key={item.id} item={item} />)
        : <EmptyState icon="🗓️" title="Sin actividad en este mes"
          description="Cuando registres tipificaciones, pesajes, atenciones a vecinos o incidentes, aparecerán aquí ordenados por fecha." />}

    <AppButton variant="secondary" icon="↻" title="Actualizar control" loading={loading}
      onPress={refresh} />
  </AppScreen>;
}

function BreakdownRow({ icon, label, detail, kg }: {
  icon: string; label: string; detail: string; kg: number;
}) {
  return <View style={styles.breakdownRow}>
    <Text style={styles.breakdownIcon}>{icon}</Text>
    <View style={styles.breakdownText}>
      <Text type="smallBold" numberOfLines={1}>{label}</Text>
      <Text style={styles.breakdownDetail}>{detail}</Text>
    </View>
    <Text style={styles.breakdownKg}>{kg.toLocaleString('es-PE', { maximumFractionDigits: 2 })} kg</Text>
  </View>;
}

const styles = StyleSheet.create({
  breakdown: { gap: 10 },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 34, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 8 },
  breakdownIcon: { fontSize: 16, lineHeight: 22, width: 22, textAlign: 'center' },
  breakdownText: { flex: 1, minWidth: 0, gap: 1 },
  breakdownDetail: { color: UI.muted, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  breakdownKg: { color: UI.primaryDark, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  noteBox: { gap: 5, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 11 },
});

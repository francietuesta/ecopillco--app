import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, CitizenNav, EmptyState, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { DriverIncidentCard } from '@/components/ui/driver-incident-card';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { loadDriverIncidents } from '@/lib/driver-incidents';

/**
 * Vista ciudadana de los incidentes que el equipo de recolección registra en
 * su jornada. La información llega desde la función SQL pública y limitada
 * `ecopillco_driver_incidents`.
 */
export default function DriverIncidentsScreen() {
  const load = useCallback(() => loadDriverIncidents(), []);
  const { data: incidents, loading, error, refresh } = useRemoteData(load, []);
  const pending = incidents.filter((item) => item.estado !== 'atendida').length;
  const attended = incidents.filter((item) => item.estado === 'atendida').length;

  return <AppScreen title="Incidentes de recolección" subtitle="Reportes del equipo de limpieza"
    footer={<CitizenNav active="Avisos" />}>
    <View style={styles.hero}>
      <View style={styles.heroIcon}><Text style={styles.heroEmoji}>⚠️</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">Lo que ocurre en tu ruta</Text>
        <Text type="small" themeColor="textSecondary">
          Obstáculos, rechazos de material y problemas operativos reportados por el equipo de recolección.
        </Text>
      </View>
    </View>

    <View style={styles.metrics}>
      <Stat icon="📋" value={incidents.length} label="incidentes" />
      <Stat icon="🕒" value={pending} label="en atención" />
      <Stat icon="✓" value={attended} label="atendidos" />
    </View>

    {error ? <Notice error>
      No pudimos cargar los incidentes. Revisa tu conexión y vuelve a intentarlo.
      Si el problema continúa, la municipalidad debe aplicar la migración de reportes de incidentes.
    </Notice> : null}

    <SectionTitle action={<Badge tone="gray" dot>{incidents.length}</Badge>}>Incidentes reportados</SectionTitle>
    {loading && !incidents.length ? <ActivityIndicator color={UI.primary} />
      : incidents.length
        ? incidents.map((incident) => <DriverIncidentCard key={incident.id} incident={incident} />)
        : <EmptyState icon="✅" title="Sin incidentes reportados" description="El equipo de recolección no ha reportado incidentes todavía." />}

    <AppButton variant="secondary" icon="↻" title="Actualizar incidentes" loading={loading} onPress={refresh} />
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 13 },
  heroIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.accentTint, alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 23, lineHeight: 29 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

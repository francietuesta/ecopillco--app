import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { FieldRecordForm } from '@/components/field-record-form';
import { WeighingControl } from '@/components/weighing-control';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { SessionAction } from '@/components/session-action';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, routeLength, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';
import { fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import {
  fetchFieldRecords, formatKg, pendingFieldRecords, summarizeFieldRecords,
  syncPendingFieldRecords, type FieldRecord,
} from '@/lib/field-records';
import { MATERIAL_TYPES } from '@/lib/waste-typing';

export default function CollectorRouteScreen() {
  const { profile } = useSession();
  const { fleet, assignedRouteId, startAssigned, finishAssigned, toggleDeviation } = useSimulation();
  const { data: reports, loading, error, refresh } = useRemoteData(fetchReports, []);
  const loadFieldRecords = useCallback(() => fetchFieldRecords(profile?.id), [profile?.id]);
  const { data: fieldRecords, loading: fieldLoading, error: fieldError, refresh: refreshFieldRecords } = useRemoteData(loadFieldRecords, []);
  const [pending, setPending] = useState<FieldRecord[]>([]);
  const [showFieldModal, setShowFieldModal] = useState(false);
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const vehicle = fleet.find((v) => v.routeId === assignedRouteId)!;
  const running = vehicle.status === 'en_curso';
  const position = vehiclePosition(vehicle);
  const percent = Math.min(100, Math.round(vehicle.meters / routeLength(route.points) * 100));

  useEffect(() => {
    let active = true;
    void (async () => {
      const synced = await syncPendingFieldRecords();
      if (!active) return;
      setPending(await pendingFieldRecords());
      if (synced > 0) refreshFieldRecords();
    })();
    return () => { active = false; };
  }, [refreshFieldRecords]);

  const refreshFieldData = useCallback(async () => {
    setPending(await pendingFieldRecords());
    refreshFieldRecords();
  }, [refreshFieldRecords]);

  const mergedFieldRecords = [...pending, ...fieldRecords.filter((record) => !pending.some((queued) => queued.id === record.id))];
  const fieldSummary = summarizeFieldRecords(mergedFieldRecords);

  return <AppScreen title="Mi recorrido" subtitle="EcoPillco · Conductor" back={false} action={<SessionAction />}>
    <Card><Badge>Asignación de prueba · {route.truck}</Badge><Text type="title">{route.name}</Text>
      <Text type="small" themeColor="textSecondary">{route.streets}</Text><Text type="smallBold">{route.schedule} · {route.days}</Text>
    </Card>
    <FleetMap routeId={route.id} reports={reports} />
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Badge tone={running ? 'green' : 'gray'}>{routeStatus(vehicle.status)}</Badge><Badge tone={vehicleOutside(vehicle) ? 'amber' : 'green'}>{vehicleOutside(vehicle) ? 'Fuera de geocerca' : 'Dentro del sector'}</Badge>
      </View>
      <Text type="subtitle">Avance del recorrido · {percent}%</Text>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 8, backgroundColor: UI.border, borderRadius: 4, overflow: 'hidden' }}>
        <View style={{ height: 8, width: `${percent}%`, backgroundColor: route.color }} />
      </View>
      <Text type="small" themeColor="textSecondary">GPS simulado: {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
      <AppButton title={running ? 'Finalizar recorrido' : vehicle.status === 'completada' ? 'Iniciar nuevo recorrido' : 'Iniciar recorrido'} onPress={running ? finishAssigned : startAssigned} />
      <AppButton title={vehicle.deviating ? 'Volver a la ruta asignada' : 'Probar salida de geocerca'} secondary disabled={!running} onPress={toggleDeviation} />
      <Text type="small" themeColor="textSecondary">El movimiento avanza cada segundo a velocidad de prueba ×5. Finalizar detiene el camión. La asignación es local y simulada.</Text>
    </Card>

    <WeighingControl />

    <Card style={{ backgroundColor: UI.tint }}>
      <Badge tone="green">Módulo 2 · Registro operativo</Badge>
      <Text type="subtitle">Registro Operativo en Campo</Text>
      <Text type="small" themeColor="textSecondary">Tipificación del material, pesaje en kg, incidencias y evidencia fotográfica de tu jornada.</Text>
      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}><Text style={styles.summaryNumber}>{formatKg(fieldSummary.totalKg)}</Text><Text type="small" style={{ color: UI.muted }}>kg registrados</Text></View>
        <View style={styles.summaryItem}><Text style={styles.summaryNumber}>{fieldSummary.count}</Text><Text type="small" style={{ color: UI.muted }}>registros</Text></View>
        <View style={styles.summaryItem}><Text style={styles.summaryNumber}>{fieldSummary.incidents}</Text><Text type="small" style={{ color: UI.muted }}>incidencias</Text></View>
      </View>
      {fieldLoading ? <ActivityIndicator color={UI.primary} /> : null}
      {fieldError ? <Notice error>No pudimos leer los registros remotos. Los nuevos se guardarán en este dispositivo hasta aplicar la migración del Módulo 2.</Notice> : null}
      {pending.length ? <Notice>{pending.length} registro(s) pendiente(s) de sincronizar con Supabase.</Notice> : null}
      <AppButton title="Abrir Registro Operativo en Campo  →" onPress={() => setShowFieldModal(true)} />
    </Card>

    <Card>
      <Badge tone="green">Tipificación · Cuadrilla</Badge>
      <Text type="subtitle">Tipificación de Residuos</Text>
      <Text type="small" themeColor="textSecondary">Clasifica varios materiales aprovechables en una misma parada. Registra el peso estimado y el estado de cada uno antes de guardar.</Text>
      <View style={styles.materialPreview}>
        {MATERIAL_TYPES.map((type) => <View key={type.id} style={styles.materialChip} accessibilityLabel={type.label}>
          <Text style={{ color: type.color, fontSize: 21, lineHeight: 26 }}>{type.icon}</Text>
        </View>)}
      </View>
      <AppButton title="Abrir Tipificación de Residuos  →" onPress={() => router.push('/waste-typing')} />
    </Card>

    <SectionTitle>Reportes ciudadanos</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} /> : error ? <Notice error>No pudimos consultar los reportes de Supabase. Puedes usar la simulación y volver a intentar la consulta.</Notice> : reports.filter((r) => r.estado === 'pendiente').length ?
      reports.filter((r) => r.estado === 'pendiente').map((r) => <Card key={r.id}><Badge tone="amber">Pendiente</Badge><Text type="smallBold">{r.descripcion}</Text></Card>) :
      <EmptyState title="Sin pendientes" description="Los reportes disponibles para tu cuenta aparecerán aquí." />}
    <AppButton secondary title="Actualizar reportes" disabled={loading} onPress={refresh} />

    <Modal visible={showFieldModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowFieldModal(false)}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FieldRecordForm onCancel={() => setShowFieldModal(false)} onSaved={() => { void refreshFieldData(); }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </AppScreen>;
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryItem: { flex: 1, backgroundColor: UI.surface, borderRadius: 12, padding: 10, gap: 2 },
  summaryNumber: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: UI.ink },
  materialPreview: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  materialChip: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 16, paddingBottom: 32, gap: 16 },
});

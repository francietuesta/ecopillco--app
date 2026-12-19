import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { FieldRecordForm } from '@/components/field-record-form';
import { WeighingControl } from '@/components/weighing-control';
import { CampaignPopup } from '@/components/ui/campaign-popup';
import { DriverMonthSummaryCard } from '@/components/ui/driver-month-summary';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, ProgressBar, SectionTitle, Stat } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { ConductorMenu } from '@/components/ui/conductor-menu';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, routeLength, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useDriverGps } from '@/lib/driver-gps';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useSimulation, useSimulationControls } from '@/lib/simulation';
import { fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import { fetchFieldRecords, formatKg, pendingFieldRecords, summarizeFieldRecords,
  syncPendingFieldRecords, type FieldRecord,
} from '@/lib/field-records';
import { syncDriverPendingData } from '@/lib/driver-sync';
import { daysLabel, loadAssignments, resolveDriverAssignment, type RouteAssignment } from '@/lib/route-assignments';
import { MATERIAL_TYPES } from '@/lib/waste-typing';
import { useNotifications } from '@/lib/notifications';

export default function CollectorRouteScreen() {
  const { profile } = useSession();
  const { assignedRouteId } = useSimulationControls();
  const gps = useDriverGps();
  const { notifications, unreadCount } = useNotifications('conductor');
  const { data: reports, loading, error, refresh } = useRemoteData(fetchReports, []);
  const loadFieldRecords = useCallback(() => fetchFieldRecords(profile?.id), [profile?.id]);
  const { data: fieldRecords, loading: fieldLoading, error: fieldError, refresh: refreshFieldRecords } = useRemoteData(loadFieldRecords, []);
  const [pending, setPending] = useState<FieldRecord[]>([]);
  const [showFieldModal, setShowFieldModal] = useState(false);
  const [assignment, setAssignment] = useState<RouteAssignment | null>(null);
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const routeDays = assignment ? daysLabel(assignment.days) : route.days;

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

  useEffect(() => {
    let active = true;
    void loadAssignments()
      .then((result) => {
        if (active) setAssignment(resolveDriverAssignment(result.assignments, profile?.id || '', profile?.name));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [profile?.id, profile?.name]);

  // Reintenta subir a Supabase lo que quedó pendiente mientras no había red.
  useFocusEffect(useCallback(() => {
    if (!profile?.id) return;
    void syncDriverPendingData();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncDriverPendingData();
    });
    return () => subscription.remove();
  }, [profile?.id]));

  const refreshFieldData = useCallback(async () => {
    setPending(await pendingFieldRecords());
    refreshFieldRecords();
  }, [refreshFieldRecords]);

  const mergedFieldRecords = [...pending, ...fieldRecords.filter((record) => !pending.some((queued) => queued.id === record.id))];
  const fieldSummary = summarizeFieldRecords(mergedFieldRecords);
  const citizenCount = new Set(mergedFieldRecords.map((record) => record.ciudadano_dni).filter(Boolean)).size;

  return <AppScreen title="Mi recorrido" subtitle="EcoPillco · Conductor" back={false}
    action={<ConductorMenu />}>
    {profile ? <CampaignPopup userId={profile.id} role="conductor" /> : null}

    <SectionTitle>Ruta en el mapa</SectionTitle>
    <FleetMap routeId={route.id} reports={reports} />
    <AppButton title="Ver mapa en pantalla completa" icon="⛶" variant="secondary"
      onPress={() => router.push('/collector-live-map')} />

    <DriverMonthSummaryCard />

    <Card style={styles.moduleCard}>
      <View style={styles.moduleHead}>
        <View style={styles.moduleIcon}><Text style={styles.moduleEmoji}>🔔</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Badge tone={unreadCount ? 'amber' : 'gray'} dot={unreadCount > 0}>Módulo 7</Badge>
          <Text type="subtitle">Avisos y reportes de incidentes</Text>
        </View>
        {unreadCount ? <Badge tone="amber" dot>{`${unreadCount} nuevo(s)`}</Badge> : null}
      </View>
      <Text type="small" themeColor="textSecondary">
        {notifications[0]?.titulo
          ? `Último aviso: ${notifications[0].titulo}.`
          : 'Revisa los mensajes del equipo administrativo y reporta incidentes de tu jornada.'}
      </Text>
      <View style={styles.moduleActions}>
        <AppButton icon="🔔" title="Avisos operativos" onPress={() => router.push('/notifications')} />
        <AppButton variant="secondary" icon="⚠️" title="Reportes de incidentes" onPress={() => router.push('/help-tutorials')} />
      </View>
    </Card>
    <Card style={styles.gpsCard}>
      <View style={styles.moduleHead}>
        <View style={[styles.moduleIcon, { backgroundColor: gps.active ? UI.tint : UI.input }]}>
          <Text style={styles.moduleEmoji}>📡</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Badge tone={gps.active ? 'green' : 'gray'} dot>{gps.active ? 'GPS real activo' : 'GPS del celular'}</Badge>
          <Text type="subtitle">Enviar mi ubicación real</Text>
        </View>
      </View>
      <Text type="small" themeColor="textSecondary">
        Mientras está activo, el panel y los vecinos ven la posición real de tu celular, no la simulación.
        Se actualiza cada 5–10 segundos.
      </Text>
      {gps.lastFix ? <View style={styles.gpsStats}>
        <View style={styles.gpsStat}>
          <Text style={styles.gpsStatValue}>{gps.lastFix.accuracy !== null ? `${Math.round(gps.lastFix.accuracy)} m` : '—'}</Text>
          <Text style={styles.gpsStatLabel}>Precisión</Text>
        </View>
        <View style={styles.gpsStat}>
          <Text style={styles.gpsStatValue}>{gps.lastFix.speedKmh !== null ? gps.lastFix.speedKmh.toFixed(1) : '—'}</Text>
          <Text style={styles.gpsStatLabel}>km/h</Text>
        </View>
        <View style={styles.gpsStat}>
          <Text style={styles.gpsStatValue}>{new Date(gps.lastFix.timestamp).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}</Text>
          <Text style={styles.gpsStatLabel}>Último envío</Text>
        </View>
      </View> : null}
      {gps.error ? <Notice error>{gps.error}</Notice> : null}
      <AppButton
        icon={gps.active ? '⏹' : '📡'}
        title={gps.starting ? 'Activando GPS…' : gps.active ? 'Detener GPS del celular' : 'Activar GPS del celular'}
        loading={gps.starting}
        variant={gps.active ? 'secondary' : 'primary'}
        onPress={() => { if (gps.active) gps.stop(); else void gps.start(assignedRouteId); }}
      />
      <Text type="small" themeColor="textSecondary" style={styles.help}>
        Si la app se cierra o el teléfono suspende el proceso, el envío se detiene. Para seguimiento continuo sin el
        celular se necesita el rastreador del vehículo.
      </Text>
    </Card>

    <CollectorProgressCard routeDays={routeDays} />

    <WeighingControl />

    <Card style={styles.moduleCard}>
      <View style={styles.moduleHead}>
        <View style={styles.moduleIcon}><Text style={styles.moduleEmoji}>📝</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Badge tone="green" dot>Módulo 2</Badge>
          <Text type="subtitle">Registro Operativo en Campo</Text>
        </View>
      </View>
      <Text type="small" themeColor="textSecondary">Ciudadano identificado por DNI, tipificación del material y pesaje en kg de tu jornada.</Text>
      <View style={styles.stats}>
        <Stat value={formatKg(fieldSummary.totalKg)} label="kg registrados" />
        <Stat value={fieldSummary.count} label="registros" />
        <Stat value={citizenCount} label="ciudadanos" />
      </View>
      {fieldLoading ? <ActivityIndicator color={UI.primary} /> : null}
      {fieldError ? <Notice error>No pudimos leer los registros remotos. Los nuevos se guardarán en este dispositivo hasta aplicar la migración del Módulo 2.</Notice> : null}
      {pending.length ? <Notice>{pending.length} registro(s) pendiente(s) de sincronizar con Supabase.</Notice> : null}
      <AppButton icon="→" title="Abrir registro en campo" onPress={() => setShowFieldModal(true)} />
    </Card>

    <Card>
      <View style={styles.moduleHead}>
        <View style={[styles.moduleIcon, { backgroundColor: '#E9F1FE' }]}><Text style={styles.moduleEmoji}>♻️</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Badge tone="blue" dot>Cuadrilla</Badge>
          <Text type="subtitle">Tipificación de Residuos</Text>
        </View>
      </View>
      <Text type="small" themeColor="textSecondary">Clasifica varios materiales aprovechables en una misma parada. En modo segregación primero escanea el QR del DNI del vecino: el formulario se habilita al validar que figura en el padrón y luego puedes adjuntar una foto de evidencia.</Text>
      <View style={styles.materialPreview}>
        {MATERIAL_TYPES.map((type) => <View key={type.id} style={[styles.materialChip, { backgroundColor: `${type.color}14` }]} accessibilityLabel={type.label}>
          <Text style={{ color: type.color, fontSize: 21, lineHeight: 26 }}>{type.icon}</Text>
        </View>)}
      </View>
      <AppButton icon="→" title="Abrir tipificación de residuos" onPress={() => router.push('/waste-typing')} />
    </Card>

    <SectionTitle action={<Badge tone="amber" dot>{reports.filter((r) => r.estado === 'pendiente').length} pendiente(s)</Badge>}>Reportes ciudadanos</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} /> : error ? <Notice error>No pudimos consultar los reportes de Supabase. Puedes usar la simulación y volver a intentar la consulta.</Notice> : reports.filter((r) => r.estado === 'pendiente').length ?
      reports.filter((r) => r.estado === 'pendiente').map((r) => <Card key={r.id} style={styles.reportCard}>
        <View style={styles.reportRow}>
          <View style={styles.reportIcon}><Text style={styles.reportEmoji}>📍</Text></View>
          <View style={{ flex: 1, gap: 4 }}><Badge tone="amber" dot>Pendiente</Badge><Text type="smallBold">{r.descripcion}</Text></View>
        </View>
      </Card>) :
      <EmptyState title="Sin pendientes" description="Los reportes disponibles para tu cuenta aparecerán aquí." icon="✅" />}
    <AppButton variant="secondary" title="Actualizar reportes" disabled={loading} onPress={refresh} />

    <Modal visible={showFieldModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowFieldModal(false)}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <FieldRecordForm onCancel={() => setShowFieldModal(false)} onSaved={() => { void refreshFieldData(); }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </AppScreen>;
}

/** Tarjeta reactiva del recorrido: se actualiza con el camión sin repintar el resto. */
function CollectorProgressCard({ routeDays }: { routeDays: string }) {
  const { fleet, assignedRouteId, startAssigned, finishAssigned, toggleDeviation } = useSimulation();
  const { positions } = useLiveFleet();
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const vehicle = fleet.find((v) => v.routeId === assignedRouteId)!;
  const running = vehicle.status === 'en_curso';
  const liveCandidate = positions[route.id];
  const livePosition = liveCandidate && isLivePositionFresh(liveCandidate) ? liveCandidate : null;
  const position = livePosition
    ? { latitude: livePosition.latitude, longitude: livePosition.longitude }
    : vehiclePosition(vehicle);
  const outside = livePosition ? livePosition.outside : vehicleOutside(vehicle);
  const percent = Math.min(100, Math.round(vehicle.meters / routeLength(route.points) * 100));
  return <Card>
    <View style={styles.progressRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text type="subtitle">Avance del recorrido</Text>
        <Text type="small" themeColor="textSecondary">{routeDays}</Text>
      </View>
      <Text style={styles.percent}>{percent}%</Text>
    </View>
    <ProgressBar value={percent} color={route.color} />
    <View style={styles.statusRow}>
      <Badge tone={running ? 'green' : 'gray'} dot>{routeStatus(livePosition?.status ?? vehicle.status)}</Badge>
      <Badge tone={outside ? 'amber' : 'green'} dot>{outside ? 'Fuera de geocerca' : 'Dentro del sector'}</Badge>
    </View>
    <View style={styles.gpsBox}>
      <Text style={styles.gpsIcon}>📡</Text>
      <View style={{ flex: 1 }}>
        <Text type="smallBold">Ubicación del camión</Text>
        <Text type="small" themeColor="textSecondary">{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
      </View>
    </View>
    <AppButton icon={running ? '⏹' : '▶'} title={running ? 'Finalizar recorrido' : vehicle.status === 'completada' ? 'Iniciar nuevo recorrido' : 'Iniciar recorrido'}
      onPress={running ? finishAssigned : startAssigned} />
    <AppButton variant="secondary" title={vehicle.deviating ? 'Volver a la ruta asignada' : 'Probar salida de geocerca'}
      disabled={!running} onPress={toggleDeviation} />
    <Text type="small" themeColor="textSecondary" style={styles.help}>
      El movimiento avanza cada segundo. Finalizar detiene el camión. La asignación se guarda en este dispositivo.
    </Text>
  </Card>;
}

const styles = StyleSheet.create({
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  percent: { fontSize: 30, lineHeight: 36, fontWeight: '800', color: UI.primaryDark, letterSpacing: -1 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gpsBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  gpsIcon: { fontSize: 19, lineHeight: 25 },
  help: { fontSize: 11, lineHeight: 16 },

  moduleCard: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  gpsCard: { gap: 10, borderColor: UI.tintStrong },
  gpsStats: { flexDirection: 'row', alignItems: 'center', backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, paddingVertical: 9 },
  gpsStat: { flex: 1, alignItems: 'center', gap: 1 },
  gpsStatValue: { color: UI.ink, fontSize: 15, lineHeight: 20, fontWeight: '800' },
  gpsStatLabel: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },
  moduleHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  moduleIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  moduleEmoji: { fontSize: 22, lineHeight: 28 },
  moduleActions: { gap: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  materialPreview: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  materialChip: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },

  reportCard: { padding: 14 },
  reportRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  reportIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FEF0DE', alignItems: 'center', justifyContent: 'center' },
  reportEmoji: { fontSize: 20, lineHeight: 26 },

  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 16, paddingBottom: 32, gap: 16 },
});

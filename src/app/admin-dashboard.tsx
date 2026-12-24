import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { RouteProgramming } from '@/components/ui/route-programming';
import { CampaignManager } from '@/components/ui/campaign-manager';
import { NewsManager } from '@/components/ui/news-manager';
import { TutorialManager } from '@/components/ui/tutorial-manager';
import { RatingsManager } from '@/components/ui/ratings-manager';
import { BenefitManager } from '@/components/ui/benefit-manager';
import { SegregationRegistry } from '@/components/ui/segregation-registry';
import { SegregationCollectionControl } from '@/components/ui/segregation-collection-control';
import { OperationsTeam } from '@/components/ui/operations-team';
import { UserManager } from '@/components/ui/user-manager';
import { ReportsCenter } from '@/components/ui/reports-center';
import { ExportsCenter } from '@/components/ui/exports-center';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { GeofenceAlerts } from '@/components/ui/geofence-alerts';
import { GpsDeviceRoutesView } from '@/components/ui/gps-device-routes';
import { ReportDispatchButton, urgencyMeta } from '@/components/ui/report-dispatch';
import { FleetMap } from '@/components/fleet-map';
import { SessionAction } from '@/components/session-action';
import { routeStatus } from '@/lib/models';
import type { Report } from '@/lib/reports';
import { supabase } from '@/lib/supabase';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { formatTons } from '@/lib/analytics';
import { hasPermission, type Permission } from '@/lib/permissions';
import { cardShadow, UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { devicePlateForRoute } from '@/lib/gps-devices';
import { useGpsDevices } from '@/hooks/use-gps-devices';
import { useSimulation } from '@/lib/simulation';
import { fetchReports, reportWasteLabel } from '@/lib/reports';
import { useSession } from '@/lib/session';
import {
  fetchFieldRecords, formatKg, formatRecordDate, incidenceLabel, incidenceTone,
  summarizeFieldRecords, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import {
  fetchWasteTyping, groupWasteTyping, materialLabel, stateLabel, stateTone,
  summarizeWasteTyping, typingKindLabel, type WasteTypingRow,
} from '@/lib/waste-typing';
import {
  ADMIN_PERMISSIONS, DEMO_FIELD_RECORDS, DEMO_REPORTS, DEMO_USERS, type AdminUser,
} from '@/lib/demo-admin';

type User = AdminUser;

/** Resultado de carga: filas reales o respaldo de demostración. */
type LoadResult<T> = { items: T[]; demo: boolean };

const TABS = [
  { label: 'Dashboard', icon: '📊', permission: 'monitoreo' },
  { label: 'Monitoreo', icon: '◎', permission: 'monitoreo' },
  { label: 'Programación', icon: '🗓', permission: 'programacion' },
  { label: 'Usuarios y Roles', icon: '👥', permission: 'usuarios' },
  { label: 'Reportes y Ayuda', icon: '⚑', permission: 'reportes' },
  { label: 'Calificaciones', icon: '⭐', permission: 'reportes' },
  { label: 'Registros', icon: '▤', permission: 'reportes' },
  { label: 'Segregación', icon: '♻️', permission: 'segregacion' },
  { label: 'Campañas (beneficios)', icon: '🎁', permission: 'campanas' },
  { label: 'Pop-ups', icon: '📣', permission: 'campanas' },
  { label: 'Novedades', icon: '📰', permission: 'novedades' },
  { label: 'Tutoriales', icon: '📚', permission: 'tutoriales' },
  { label: 'Equipo', icon: '◍', permission: 'equipo' },
  { label: 'Exportaciones', icon: '📥', permission: 'exportaciones' },
] as const satisfies readonly { label: string; icon: string; permission: Permission }[];

type TabId = typeof TABS[number]['label'];

const ROLES = [
  { id: 'ciudadano', label: 'Ciudadano' },
  { id: 'conductor', label: 'Conductor' },
  { id: 'cuadrilla', label: 'Cuadrilla' },
  { id: 'supervisor', label: 'Supervisor' },
  { id: 'administrativo', label: 'Administrativo' },
] as const;

const PAGE_COPY: Record<TabId, { badge: string; title: string; subtitle: string }> = {
  Dashboard: {
    badge: 'Analítica y KPIs',
    title: 'Tablero de Control',
    subtitle: 'Indicadores de rendimiento del distrito: toneladas valorizadas, cobertura, eficiencia y reportes.',
  },
  Monitoreo: {
    badge: 'Centro de operaciones',
    title: 'Tu distrito,\nen un solo mapa.',
    subtitle: 'Monitorea las rutas de prueba y atiende reportes reales de la comunidad.',
  },
  Programación: {
    badge: 'Rutas y horarios',
    title: 'Programa el distrito,\nturno por turno.',
    subtitle: 'Asigna rutas, cuadrillas y horarios que verán los conductores y el cronograma distrital.',
  },
  'Usuarios y Roles': {
    badge: 'Gestión de usuarios',
    title: 'Usuarios y Roles',
    subtitle: 'Visualiza, filtra y gestiona perfiles y permisos del distrito.',
  },
  'Reportes y Ayuda': {
    badge: 'Reportes y Centro de ayuda',
    title: 'Reportes de ciudadanos\ny conductores',
    subtitle: 'Una sola bandeja: alertas, incidencias y solicitudes de ayuda con buscador, fechas y estado de atención.',
  },
  Calificaciones: {
    badge: 'Opinión del servicio',
    title: 'Cómo califican\nla recolección.',
    subtitle: 'Valoraciones de 1 a 5 estrellas enviadas por los vecinos desde «Tu opinión cuenta» en la app del ciudadano.',
  },
  Registros: {
    badge: 'Módulo 2 · trabajo de campo',
    title: 'Pesajes, incidencias\ny tipificación',
    subtitle: 'Resumen de lo que registran los conductores durante la jornada: pesajes, incidencias y tipificación de residuos.',
  },
  Segregación: {
    badge: 'Módulo 8 · segregación en origen',
    title: 'Vecinos empadronados',
    subtitle: 'Acumulado total en toneladas y por cada vecino empadronado. Agrega, da de baja o quita a los vecinos que separan residuos en casa: su DNI es el QR que escanea el conductor.',
  },
  'Campañas (beneficios)': {
    badge: 'Beneficios para la comunidad',
    title: 'Campañas que premian\ntu compromiso.',
    subtitle: 'Crea y programa promociones de comercios aliados. Las campañas activas aparecen en la sección Beneficios de la app del ciudadano.',
  },
  'Pop-ups': {
    badge: 'Publicidad y comunicación',
    title: 'Mensajes que llegan,\njusto a tiempo.',
    subtitle: 'Crea, programa y pausa pop-ups informativos, educativos y comerciales que se muestran al abrir la app.',
  },
  Novedades: {
    badge: 'Comunicación del distrito',
    title: 'Novedades para\ntu comunidad.',
    subtitle: 'Publica noticias, campañas y avisos que los ciudadanos verán en el menú «Novedades» de su app.',
  },
  Tutoriales: {
    badge: 'Educación ciudadana',
    title: 'Tutoriales para\ntu comunidad.',
    subtitle: 'Crea y publica tutoriales que los ciudadanos verán en el menú «Tutoriales» de su app.',
  },
  Equipo: {
    badge: 'Talento del servicio',
    title: 'Equipo del distrito',
    subtitle: 'Registra a los titulares y auxiliares con su celular y vehículo, y revisa las cuentas de acceso del personal.',
  },
  Exportaciones: {
    badge: 'Descargas · Excel',
    title: 'Toda la información,\nen un solo lugar.',
    subtitle: 'Descarga un archivo Excel por sección: reportes, registros, pesajes, tipificación, recolección por familia, usuarios, rutas, campañas, ayuda, avisos, segregación y equipo.',
  },
};

function reportDate(value?: string) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

/** Primer instante del día para un texto AAAA-MM-DD (hora local). */
function dayStart(value: string): number | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function roleLabel(role: string) {
  return ROLES.find((item) => item.id === role)?.label ?? role;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}>
    <Text type="smallBold" themeColor="textSecondary" style={styles.detailLabel}>{label}</Text>
    <Text type="small" style={styles.detailValue}>{value}</Text>
  </View>;
}

async function fetchUsers(): Promise<User[]> {
  const { data, error } = await supabase.from('usuarios').select('id, nombre, rol, activo');
  if (error) throw error;
  return (data || []).map((u) => ({
    id: u.id,
    nombre: u.nombre,
    rol: u.rol,
    activo: u.activo !== false,
    permisos: ADMIN_PERMISSIONS,
  }));
}

/* Cada cargador intenta Supabase y, si la tabla aún no existe (PGRST205) o la
 * consulta falla, devuelve filas de demostración. Así el panel nunca queda en
 * blanco antes de aplicar las migraciones SQL. */

async function loadUsers(): Promise<LoadResult<User>> {
  try {
    return { items: await fetchUsers(), demo: false };
  } catch {
    return { items: DEMO_USERS, demo: true };
  }
}

async function loadReports(): Promise<LoadResult<Report>> {
  try {
    return { items: await fetchReports(), demo: false };
  } catch {
    return { items: DEMO_REPORTS, demo: true };
  }
}

async function loadFieldRecords(): Promise<LoadResult<FieldRecord>> {
  try {
    return { items: await fetchFieldRecords(), demo: false };
  } catch {
    return { items: DEMO_FIELD_RECORDS, demo: true };
  }
}

async function loadWasteTyping(): Promise<LoadResult<WasteTypingRow>> {
  try {
    return { items: await fetchWasteTyping(), demo: false };
  } catch {
    return { items: [], demo: true };
  }
}

/**
 * Contenido de la pestaña Monitoreo. Se separa del Dashboard para que la
 * simulación de la flota (que actualiza posiciones cada segundo) solo vuelva a
 * renderizar esta sección y no todo el panel administrativo.
 */
function FleetMonitor({ reports }: { reports: Report[] }) {
  const { fleet, resetDemo, toggleDeviation } = useSimulation();
  const liveFleet = useLiveFleet();
  const { routes: appRoutes } = useAppRoutes();
  const gps = useGpsDevices();
  const livePositions = Object.values(liveFleet.positions);
  const hasLivePositions = livePositions.length > 0;
  const activeTrucks = hasLivePositions
    ? livePositions.filter((position) => position.status === 'en_curso').length
    : fleet.filter((vehicle) => vehicle.status === 'en_curso').length;
  const outsideTrucks = hasLivePositions
    ? livePositions.filter((position) => position.outside).length
    : fleet.filter(vehicleOutside).length;
  const firstRoute = DEMO_ROUTES.find((route) => route.id === fleet[0]?.routeId) ?? DEMO_ROUTES[0];

  return <>
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
      <AppButton compact variant="secondary" icon="⛶" title="Ver mapa en pantalla completa"
        onPress={() => router.push('/admin-live-map')} />
    </View>
    <FleetMap reports={reports} />
    <GpsDeviceRoutesView gps={gps} />
    <GeofenceAlerts />
    <View style={styles.grid}>
      <Stat value={activeTrucks} label={hasLivePositions ? 'Camiones activos · en vivo' : 'Camiones activos · demo'} icon="🚛" />
      <Stat value={outsideTrucks} label={hasLivePositions ? 'Fuera de geocerca · en vivo' : 'Fuera de geocerca · demo'} icon="📍" />
      <Stat value={liveFleet.alerts.length} label="Alertas abiertas" icon="⚠️" />
    </View>
    <SectionTitle>Estado de la flota</SectionTitle>
    {appRoutes.map((route) => {
      const live = liveFleet.positions[route.id];
      const liveFresh = !!live && isLivePositionFresh(live);
      const vehicle = fleet.find((v) => v.routeId === route.id);
      const statusLabel = hasLivePositions ? (liveFresh ? 'En vivo' : 'Sin señal') : routeStatus(vehicle?.status ?? 'pendiente');
      const tone = hasLivePositions ? (liveFresh ? 'green' : 'gray') : vehicle?.status === 'en_curso' ? 'green' : 'gray';
      const positionText = hasLivePositions
        ? (live ? `${live.latitude.toFixed(5)}, ${live.longitude.toFixed(5)}` : 'Sin señal')
        : vehicle ? `${vehiclePosition(vehicle).latitude.toFixed(5)}, ${vehiclePosition(vehicle).longitude.toFixed(5)}` : 'Sin señal';
      const plate = devicePlateForRoute(gps.devices, route.id) || live?.vehicle?.trim() || '';
      return <Card key={route.id} style={{ borderLeftWidth: 4, borderLeftColor: route.color }}>
        <View style={styles.vehicleHead}>
          <View style={[styles.vehicleIcon, { backgroundColor: `${route.color}14` }]}><Text style={styles.vehicleEmoji}>🚛</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text type="subtitle" style={{ fontSize: 16, lineHeight: 22 }}>{route.name}</Text>
            <Text type="small" themeColor="textSecondary">{route.sector}</Text>
          </View>
          <Badge tone={tone} dot>{statusLabel}</Badge>
        </View>
        <Text type="small" themeColor="textSecondary">🚚 Placa: {plate || 'Sin placa asignada'}</Text>
        <Text type="small" themeColor="textSecondary">📡 {positionText}</Text>
      </Card>;
    })}
    {!hasLivePositions && <AppButton secondary title="Reiniciar flota de prueba" onPress={resetDemo} />}
    {!hasLivePositions && <AppButton secondary title={fleet[0].deviating ? `Restaurar geocerca de ${firstRoute.name}` : `Probar desvío de ${firstRoute.name}`} disabled={fleet[0].status !== 'en_curso'} onPress={toggleDeviation} />}
    <Notice>Las seis rutas (RUTA I–VI) y sus horarios son aproximados y pueden variar. Cada sesión muestra su propio recorrido.</Notice>
    <AppButton secondary title="Abrir registro de campo  →" onPress={() => router.push('/field-registro')} />
  </>;
}

export default function AdminDashboardScreen() {
  const [tab, setTab] = useState<TabId>('Monitoreo');
  const { profile, signOut } = useSession();
  const team = useRemoteData(loadUsers, { items: [] as User[], demo: false });
  const reportData = useRemoteData(loadReports, { items: [] as Report[], demo: false });
  const fieldData = useRemoteData(loadFieldRecords, { items: [] as FieldRecord[], demo: false });
  const typingData = useRemoteData(loadWasteTyping, { items: [] as WasteTypingRow[], demo: false });
  const users = team.data.items;
  const reports = reportData.data.items;
  const records = fieldData.data.items;
  const typings = typingData.data.items;
  const typingSummary = summarizeWasteTyping(typings);
  const typingStops = groupWasteTyping(typings);
  const [typingDetailId, setTypingDetailId] = useState<string | null>(null);
  const typingDetail = typingDetailId
    ? typingStops.find((stop) => stop.tipificacion_id === typingDetailId) ?? null
    : null;
  const demoData = (hasPermission(profile, 'usuarios') && team.data.demo)
    || reportData.data.demo
    || fieldData.data.demo
    || typingData.data.demo;
  const [dashboardDesde, setDashboardDesde] = useState('');
  const [dashboardHasta, setDashboardHasta] = useState('');
  const fieldSummary = summarizeFieldRecords(records);
  const dashboardFrom = dayStart(dashboardDesde);
  const dashboardTo = dayStart(dashboardHasta);
  const dashboardHasRange = dashboardFrom !== null || dashboardTo !== null;
  const dashboardInvalidDates = (dashboardDesde.trim() !== '' && dashboardFrom === null)
    || (dashboardHasta.trim() !== '' && dashboardTo === null);
  const dashboardInRange = (value?: string | null) => {
    if (!dashboardHasRange) return true;
    const time = value ? new Date(value).getTime() : NaN;
    if (!Number.isFinite(time)) return false;
    if (dashboardFrom !== null && time < dashboardFrom) return false;
    if (dashboardTo !== null && time >= dashboardTo + 86_400_000) return false;
    return true;
  };
  const dashboardRecords = dashboardHasRange
    ? records.filter((record) => dashboardInRange(record.created_at))
    : records;
  const dashboardReports = dashboardHasRange
    ? reports.filter((report) => dashboardInRange(report.created_at))
    : reports;
  const dashboardFieldSummary = summarizeFieldRecords(dashboardRecords);
  const maxWasteKg = Math.max(1, ...fieldSummary.byWaste.map((item) => item.kg));
  const [busy, setBusy] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const dimensions = useWindowDimensions();
  const isDesktop = dimensions.width >= 1024;
  const visibleTabs = TABS.filter((item) => hasPermission(profile, item.permission));
  const activeTab = visibleTabs.some((item) => item.label === tab)
    ? tab
    : (visibleTabs[0]?.label ?? 'Monitoreo') as TabId;
  const pageCopy = PAGE_COPY[activeTab];

  // Botón de retroceso del panel: vuelve a la pantalla anterior si existe;
  // como el panel es la raíz del escritorio, en su defecto regresa al acceso.
  const leavePanel = () => {
    if (router.canGoBack()) { router.back(); return; }
    void signOut().catch(() => undefined);
  };

  /** Actualiza un reporte. En modo demostración cambia la lista local; con
   *  Supabase disponible guarda el estado en la tabla `reportes`. */
  const updateReport = async (report: Report, estado: 'validado' | 'atendido') => {
    setBusy(report.id); setError('');
    if (reportData.data.demo) {
      reportData.setData((current) => ({
        ...current,
        items: current.items.map((item) => item.id === report.id ? { ...item, estado } : item),
      }));
      setBusy(null);
      return;
    }
    try {
      const { data, error } = await supabase.from('reportes').update({ estado }).eq('id', report.id).select('*').single();
      if (error) throw error;
      reportData.setData((current) => ({
        ...current,
        items: current.items.map((item) => item.id === report.id ? (data as Report) : item),
      }));
    } catch {
      setError('No se pudo actualizar el reporte. Verifica los permisos de la cuenta y la migración de Supabase.');
    } finally {
      setBusy(null);
    }
  };

  // Solo una sesión administrativa activa puede ver el panel.
  if (profile?.role !== 'administrativo' && profile?.role !== 'supervisor') return <Redirect href="/login" />;

  if (!visibleTabs.length) {
    return <AppScreen title="Panel interno" subtitle="Pillcomarca · Administración" back onBack={leavePanel} action={<SessionAction />}>
      <View style={styles.restrictedView}>
        <View style={styles.restrictedCard}>
          <View style={styles.restrictedIcon}><Text style={styles.restrictedEmoji}>🔒</Text></View>
          <Text type="title" style={styles.restrictedTitle}>Sin permisos asignados</Text>
          <Text type="small" style={styles.restrictedSub}>
            Tu cuenta está activa, pero un administrador debe habilitarte al menos un módulo del panel.
          </Text>
          <AppButton title="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
        </View>
      </View>
    </AppScreen>;
  }

  // Móvil (app nativa o navegador < 1024px): ocultar todo el panel y mostrar solo la tarjeta de bloqueo
  if (!isDesktop) {
    return <AppScreen title="Panel operativo" subtitle="Pillcomarca · Administración" back onBack={leavePanel} scroll={false} action={<SessionAction />}>
      <View style={styles.restrictedView}>
        <View style={styles.restrictedCard}>
          <View style={styles.restrictedIcon}><Text style={styles.restrictedEmoji}>🔒</Text></View>
          <Text type="title" style={styles.restrictedTitle}>Acceso restringido</Text>
          <Text type="small" style={styles.restrictedSub}>El Panel de Administración solo está disponible desde una computadora de escritorio.</Text>
          <AppButton icon="🔔" title="Avisos de recolección" onPress={() => router.push('/notifications')} />
          <AppButton icon="⚑" variant="outline" title="Reportes y ayuda" onPress={() => router.push('/help-tutorials')} />
          <AppButton icon="🛡️" variant="outline" title="Política de privacidad" onPress={() => router.push('/privacy')} />
          <AppButton title="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
        </View>
      </View>
    </AppScreen>;
  }

  const reportsList = (limit?: number, source: Report[] = reports) => {
    const items = typeof limit === 'number' ? source.slice(0, limit) : source;
    if (reportData.loading) return <ActivityIndicator color={UI.primary} />;
    if (!items.length) return <EmptyState title="Sin alertas ciudadanas" description="Los reportes de los vecinos de Pillcomarca aparecerán aquí tras enviar sus alertas." icon="📝" />;
    return items.map((r) => <Card key={r.id} style={styles.reportCard}>
      <View style={styles.reportRow}>
        <View style={styles.reportIcon}>
          <Text style={styles.reportEmoji}>{(r.estado || 'pendiente') === 'pendiente' ? '⏳' : '✅'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text type="smallBold">{r.descripcion}</Text>
          <Text type="small" themeColor="textSecondary">{reportDate(r.created_at)}</Text>
          {r.tipo_desecho ? <Text type="small" themeColor="textSecondary">Tipo: {reportWasteLabel(r.tipo_desecho)}</Text> : null}
          {r.volumen ? <Text type="small" themeColor="textSecondary">Volumen: {r.volumen}</Text> : null}
        </View>
        <Badge tone={r.estado === 'atendido' ? 'green' : 'amber'}>{r.estado || 'pendiente'}</Badge>
        <Badge tone={urgencyMeta(r.urgencia).tone}>Urgencia {urgencyMeta(r.urgencia).label}</Badge>
      </View>
      {r.cuadrilla || r.vehiculo || r.asignado_a ? <View style={styles.dispatchInfo}>
        <Text type="small" themeColor="textSecondary">
          🚚 {[r.cuadrilla, r.vehiculo, r.asignado_a].filter(Boolean).join(' · ')}
        </Text>
      </View> : null}
      <View style={styles.actionButtons}>
        {r.estado !== 'atendido' ? <>
          <AppButton compact variant="outline" title="Validar" loading={busy === r.id} onPress={() => void updateReport(r, 'validado')} />
          <ReportDispatchButton report={r} onDone={reportData.refresh} />
          <AppButton compact variant="primary" color="#F28A1E" title="Marcar atendido" loading={busy === r.id} onPress={() => void updateReport(r, 'atendido')} />
        </> : null}
      </View>
    </Card>);
  };

  // Escritorio (>= 1024px): dashboard completo con barra lateral fija
  return <AppScreen title="Panel operativo" subtitle="Pillcomarca · Administración" back onBack={leavePanel} scroll={false} action={<SessionAction />}>
    <Modal visible={!!typingDetail} transparent animationType="slide" statusBarTranslucent
      onRequestClose={() => setTypingDetailId(null)}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar detalle de tipificación"
          style={StyleSheet.absoluteFill} onPress={() => setTypingDetailId(null)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>
            {typingDetail ? <>
              <View style={styles.detailHead}>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text type="subtitle">{typingDetail.conductor_nombre || 'Conductor'} · {typingDetail.sector || 'Sin sector'}</Text>
                  <Text type="small" themeColor="textSecondary">{formatRecordDate(typingDetail.created_at)}</Text>
                </View>
                <Badge tone={typingDetail.tipo_registro === 'segregacion' ? 'green' : 'blue'}>
                  {typingKindLabel(typingDetail.tipo_registro)}
                </Badge>
              </View>
              <View style={styles.detailGrid}>
                <DetailRow label="Conductor" value={typingDetail.conductor_nombre || 'Sin nombre'} />
                <DetailRow label="Sector" value={typingDetail.sector || 'Sin sector'} />
                <DetailRow label="Tipo de registro" value={typingKindLabel(typingDetail.tipo_registro)} />
                <DetailRow label="Total" value={`${formatKg(typingDetail.totalKg)} kg en ${typingDetail.items.length} material(es)`} />
                {typingDetail.codigo_segregacion ? <DetailRow label="DNI / código" value={typingDetail.codigo_segregacion} /> : null}
                <DetailRow label="Fecha" value={formatRecordDate(typingDetail.created_at)} />
                {typingDetail.pending ? <DetailRow label="Sincronización" value="Pendiente de subir" /> : null}
              </View>
              <Text type="smallBold">Materiales clasificados</Text>
              <View style={styles.detailGrid}>
                {typingDetail.items.map((item) => <View key={item.id} style={styles.detailItemRow}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text type="small">{materialLabel(item.material)} · {formatKg(item.kg)} kg</Text>
                    {item.observacion ? <Text type="small" themeColor="textSecondary">{item.observacion}</Text> : null}
                  </View>
                  <Badge tone={stateTone(item.state)}>{stateLabel(item.state)}</Badge>
                </View>)}
              </View>
              {typingDetail.evidencia_url
                ? <Image source={{ uri: typingDetail.evidencia_url }} style={styles.detailPhoto}
                    accessibilityLabel="Evidencia de la tipificación" />
                : <View style={styles.detailNoPhoto}>
                    <Text type="small" themeColor="textSecondary">Sin foto de evidencia</Text>
                  </View>}
              <AppButton variant="secondary" title="Cerrar" onPress={() => setTypingDetailId(null)} />
            </> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
    <View style={styles.desktopLayout}>
      <ScrollView style={styles.sidebar} contentContainerStyle={styles.sidebarContent} showsVerticalScrollIndicator={false}>
        <View style={styles.sidebarBrand}>
          <View style={styles.sidebarLogo}><Text style={styles.sidebarLogoText}>♻</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold">EcoPillco</Text>
            <Text type="small" themeColor="textSecondary">Administración</Text>
          </View>
        </View>
        <Text style={styles.sidebarTitle}>MENÚ</Text>
        {visibleTabs.map((item) =>
          <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: activeTab === item.label }}
            onPress={() => setTab(item.label)}
            style={({ pressed }) => [styles.navItem, activeTab === item.label && styles.navItemActive, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.navItemIcon, activeTab === item.label && styles.navItemTextActive]}>{item.icon}</Text>
            <Text style={[styles.navItemText, activeTab === item.label && styles.navItemTextActive]}>{item.label}</Text>
          </Pressable>)}
        <View style={styles.sidebarFoot}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/notifications')}
            style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.85 }]}>
            <Text style={styles.navItemIcon}>📣</Text>
            <Text style={styles.navItemText}>Avisos de recolección</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/privacy')}
            style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.85 }]}>
            <Text style={styles.navItemIcon}>🛡️</Text>
            <Text style={styles.navItemText}>Política de privacidad</Text>
          </Pressable>
          <Text type="small" themeColor="textSecondary" style={{ marginTop: 8 }}>EcoPillco · Pillco Marca</Text>
          <Badge tone="green" dot>Panel en línea</Badge>
        </View>
      </ScrollView>

      <ScrollView style={styles.mainContent} contentContainerStyle={styles.mainContentInner} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 8 }}>
          <Badge tone="green" dot>{pageCopy.badge}</Badge>
          <Text type="title">{pageCopy.title}</Text>
          <Text type="small" themeColor="textSecondary">{pageCopy.subtitle}</Text>
        </View>

        {error ? <Notice error>{error}</Notice> : null}

        {demoData ? <Notice>
          Datos de demostración: todavía no se aplicaron las tablas del panel en Supabase (carpeta supabase/migrations). Las secciones muestran información de ejemplo y los botones funcionan solo en esta pantalla hasta que las apliques.
        </Notice> : null}

        {activeTab === 'Monitoreo' ? <FleetMonitor reports={reports} /> : null}

        {activeTab === 'Dashboard' ? <>
          <Card style={{ gap: 10 }}>
            <DateRangePicker desde={dashboardDesde} hasta={dashboardHasta}
              onChange={(from, to) => { setDashboardDesde(from); setDashboardHasta(to); }}
              label="Rango de fechas del tablero"
              hint="Filtra los KPIs, el control de recolección de segregación y los últimos reportes." />
            {dashboardInvalidDates ? <Notice error>Escribe las fechas con el formato AAAA-MM-DD, por ejemplo 2026-11-24.</Notice> : null}
          </Card>
          <SectionTitle action={<Badge tone={dashboardHasRange ? 'blue' : 'gray'}>
            {dashboardHasRange ? 'Rango seleccionado' : 'Todo el histórico'}
          </Badge>}>KPIs del Distrito · Pillcomarca</SectionTitle>
          <View style={styles.grid}>
            <Stat value={formatTons(dashboardFieldSummary.totalKg)} label="t valorizadas" icon="⚖️" />
            <Stat value={dashboardFieldSummary.count} label="Registros operativos" icon="📝" />
            <Stat value={dashboardFieldSummary.incidents} label="Incidencias atendidas" icon="⚠️" />
            <Stat value={dashboardReports.length} label="Reportes ciudadanía" icon="📈" />
          </View>
          {hasPermission(profile, 'segregacion') ? <>
            <SectionTitle action={<Badge tone="green" dot>Por DNI</Badge>}>Control de recolección de segregación</SectionTitle>
            <SegregationCollectionControl
              from={dashboardFrom}
              to={dashboardTo !== null ? dashboardTo + 86_400_000 : null}
              showPeriodFilter={false} />
          </> : null}

          <SectionTitle action={<Badge tone="gray">{dashboardReports.length} en total</Badge>}>Últimos reportes</SectionTitle>
          {reportsList(5, dashboardReports)}
          <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />
        </> : null}

        {activeTab === 'Programación' ? <RouteProgramming /> : null}

        {activeTab === 'Usuarios y Roles' ? <UserManager currentUserId={profile?.id} onChanged={team.refresh} /> : null}

        {activeTab === 'Reportes y Ayuda' ? <ReportsCenter /> : null}
        {activeTab === 'Exportaciones' ? <ExportsCenter /> : null}

        {activeTab === 'Registros' ? <>
          <Notice>{fieldData.data.demo
            ? 'Pesajes de demostración: la tabla registros_campo aún no existe en Supabase. Aplica la migración del Módulo 2 para ver los registros reales de los conductores.'
            : 'Resumen del Módulo 2 con los pesajes e incidencias que registran los conductores en campo, leídos desde Supabase (tabla registros_campo).'}</Notice>
          {fieldData.loading ? <ActivityIndicator color={UI.primary} /> : null}
          {!fieldData.loading && !fieldSummary.count
            ? <EmptyState title="Sin registros de campo" description="Cuando los conductores guarden su primer pesaje del Módulo 2 aparecerá aquí." />
            : !fieldData.loading ? <>
              <View style={styles.grid}>
                <Stat value={formatKg(fieldSummary.totalKg)} label="kg recolectados" icon="⚖️" />
                <Stat value={fieldSummary.count} label="registros operativos" icon="📝" />
                <Stat value={fieldSummary.incidents} label="incidencias reportadas" icon="⚠️" />
              </View>

              <SectionTitle>Kilogramos por tipo de material</SectionTitle>
              <Card>
                {fieldSummary.byWaste.map((item) => <View key={item.id} style={styles.barRow}>
                  <View style={styles.barHead}>
                    <Text type="smallBold">{item.label}</Text>
                    <Text type="small" themeColor="textSecondary">{formatKg(item.kg)} kg · {item.count}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${Math.round(item.kg / maxWasteKg * 100)}%`, backgroundColor: UI.primary }]} />
                  </View>
                </View>)}
              </Card>

              <SectionTitle>Incidencias de la jornada</SectionTitle>
              <Card>
                {fieldSummary.byIncidence.map((item) => <View key={item.id} style={styles.incidenceRow}>
                  <Badge tone={incidenceTone(item.id)}>{incidenceLabel(item.id)}</Badge>
                  <Text type="small" themeColor="textSecondary" style={styles.incidenceCount}>{item.count} registro(s)</Text>
                </View>)}
              </Card>

              <SectionTitle>Resumen por conductor</SectionTitle>
              {fieldSummary.byConductor.length ? fieldSummary.byConductor.map((driver) => <Card key={driver.id}>
                <View style={styles.person}>
                  <View style={styles.avatar}><Text type="subtitle" style={{ color: UI.primaryDark }}>{(driver.name || 'C').charAt(0).toUpperCase()}</Text></View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text type="smallBold">{driver.name || 'Conductor'}</Text>
                    <Text type="small" themeColor="textSecondary">{formatKg(driver.kg)} kg · {driver.count} registro(s)</Text>
                  </View>
                  <Badge tone={driver.incidents ? 'amber' : 'green'}>{driver.incidents ? `${driver.incidents} incidencia(s)` : 'Sin incidencias'}</Badge>
                </View>
              </Card>) : <Notice>Aún no hay pesajes asociados a un conductor.</Notice>}

              <SectionTitle>Historial reciente</SectionTitle>
              {records.slice(0, 10).map((record) => <Card key={record.id}>
                <View style={styles.recordHeader}>
                  <Badge tone={incidenceTone(record.incidencia)}>{incidenceLabel(record.incidencia)}</Badge>
                  <Text type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>{formatRecordDate(record.created_at)}</Text>
                </View>
                <View style={styles.recordBody}>
                  {record.evidencia_url ? <Image source={{ uri: record.evidencia_url }} style={styles.thumbnail} accessibilityLabel="Evidencia fotográfica del registro" /> : null}
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text type="subtitle">{wasteLabel(record.tipo_residuo)} · {formatKg(record.kg)} kg</Text>
                    <Text type="small" themeColor="textSecondary">{record.conductor_nombre || 'Conductor'} · {record.sector}</Text>
                    {record.observacion ? <Text type="small" themeColor="textSecondary">{record.observacion}</Text> : null}
                  </View>
                </View>
              </Card>)}
            </> : null}
          <AppButton secondary title="Actualizar registros" disabled={fieldData.loading} onPress={fieldData.refresh} />

          <SectionTitle action={<Badge tone="gray">{typingSummary.stops} paradas</Badge>}>
            Tipificación de residuos
          </SectionTitle>
          {typingData.data.demo ? <Notice>
            Tipificación no disponible: la tabla registros_residuos aún no existe en Supabase. Aplica la migración del Módulo de Tipificación.
          </Notice> : null}
          {typingData.loading ? <ActivityIndicator color={UI.primary} /> : !typingSummary.stops
            ? <EmptyState title="Sin tipificaciones" description="Cuando los conductores guarden su primera tipificación (camión o segregación) aparecerá aquí." icon="♻️" />
            : <>
              <View style={styles.grid}>
                <Stat value={formatKg(typingSummary.totalKg)} label="kg tipificados" icon="♻️" />
                <Stat value={typingSummary.stops} label="paradas registradas" icon="📍" />
                <Stat value={typingSummary.rows} label="materiales clasificados" icon="▤" />
              </View>
              <SectionTitle>Últimas tipificaciones</SectionTitle>
              {typingStops.slice(0, 10).map((stop) => <Card key={stop.tipificacion_id}>
                <View style={styles.recordHeader}>
                  <Badge tone={stop.tipo_registro === 'segregacion' ? 'green' : 'blue'}>
                    {typingKindLabel(stop.tipo_registro)}
                  </Badge>
                  <Text type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>
                    {formatRecordDate(stop.created_at)}
                  </Text>
                </View>
                <View style={styles.recordBody}>
                  {stop.evidencia_url ? <Image source={{ uri: stop.evidencia_url }} style={styles.thumbnail} accessibilityLabel="Evidencia de la tipificación" /> : null}
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text type="subtitle">{stop.conductor_nombre || 'Conductor'} · {stop.sector}</Text>
                    <Text type="small" themeColor="textSecondary">
                      {formatKg(stop.totalKg)} kg en {stop.items.length} material(es){stop.codigo_segregacion ? ` · DNI ${stop.codigo_segregacion}` : ''}
                    </Text>
                    {stop.items.map((item) => <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text type="small">{materialLabel(item.material)} · {formatKg(item.kg)} kg</Text>
                      <Badge tone={stateTone(item.state)}>{stateLabel(item.state)}</Badge>
                    </View>)}
                  </View>
                </View>
                <View style={styles.actionButtons}>
                  <AppButton compact variant="outline" icon="👁" title="Ver detalles"
                    onPress={() => setTypingDetailId(stop.tipificacion_id)} />
                </View>
              </Card>)}
            </>}
          <AppButton secondary title="Actualizar tipificaciones" disabled={typingData.loading} onPress={typingData.refresh} />
        </> : null}

        {activeTab === 'Campañas (beneficios)' ? <BenefitManager /> : null}

        {activeTab === 'Pop-ups' ? <CampaignManager /> : null}

        {activeTab === 'Novedades' ? <NewsManager /> : null}
        {activeTab === 'Tutoriales' ? <TutorialManager /> : null}
        {activeTab === 'Calificaciones' ? <RatingsManager /> : null}

        {activeTab === 'Segregación' ? <>
          <SectionTitle action={<Badge tone="green" dot>Toneladas y eco-puntos</Badge>}>
            Acumulado de recolección
          </SectionTitle>
          <SegregationCollectionControl />

          <SectionTitle action={<Badge tone="gray">{typingSummary.stops} paradas</Badge>}>
            Todo lo registrado
          </SectionTitle>
          {typingData.loading ? <ActivityIndicator color={UI.primary} /> : !typingSummary.stops
            ? <EmptyState title="Sin registros todavía" description="Cuando los conductores registren materiales y pesos, aparecerán aquí." icon="♻️" />
            : typingStops.slice(0, 20).map((stop) => <Card key={stop.tipificacion_id}>
              <View style={styles.recordHeader}>
                <Badge tone={stop.tipo_registro === 'segregacion' ? 'green' : 'blue'}>
                  {typingKindLabel(stop.tipo_registro)}
                </Badge>
                <Text type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>
                  {formatRecordDate(stop.created_at)}
                </Text>
              </View>
              <View style={styles.recordBody}>
                {stop.evidencia_url ? <Image source={{ uri: stop.evidencia_url }} style={styles.thumbnail} accessibilityLabel="Evidencia de la tipificación" /> : null}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text type="subtitle">{stop.conductor_nombre || 'Conductor'} · {stop.sector}</Text>
                  <Text type="small" themeColor="textSecondary">
                    {formatKg(stop.totalKg)} kg en {stop.items.length} material(es){stop.codigo_segregacion ? ` · DNI ${stop.codigo_segregacion}` : ''}
                  </Text>
                  {stop.items.map((item) => <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text type="small">{materialLabel(item.material)} · {formatKg(item.kg)} kg</Text>
                    <Badge tone={stateTone(item.state)}>{stateLabel(item.state)}</Badge>
                  </View>)}
                </View>
              </View>
              <View style={styles.actionButtons}>
                <AppButton compact variant="outline" icon="👁" title="Ver detalles"
                  onPress={() => setTypingDetailId(stop.tipificacion_id)} />
              </View>
            </Card>)}
          <AppButton secondary title="Actualizar tipificaciones" disabled={typingData.loading} onPress={typingData.refresh} />

          <SegregationRegistry />
        </> : null}

        {activeTab === 'Equipo' ? <>
          <OperationsTeam />

          {hasPermission(profile, 'usuarios') ? <>
            <SectionTitle action={<Badge tone="gray">{users.length}</Badge>}>Cuentas de acceso al sistema</SectionTitle>
            <Notice>{team.data.demo
              ? 'Equipo de demostración: aplica la migración de la tabla usuarios para listar al personal real del distrito.'
              : 'Personal registrado en EcoPillco y su rol dentro de la operación.'}</Notice>
            {team.loading ? <ActivityIndicator color={UI.primary} />
              : users.length ? users.map((u) => <Card key={u.id}>
                <View style={styles.person}>
                  <View style={styles.avatar}><Text type="subtitle" style={{ color: UI.primaryDark }}>{(u.nombre || 'U').charAt(0).toUpperCase()}</Text></View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text type="smallBold">{u.nombre || 'Sin nombre'}</Text>
                    <Badge tone="gray">{roleLabel(u.rol)}</Badge>
                  </View>
                  <Badge tone={u.activo ? 'green' : 'gray'} dot>{u.activo ? 'Activa' : 'Suspendida'}</Badge>
                </View>
              </Card>) : <EmptyState title="Sin usuarios visibles" description="Los usuarios disponibles para tu cuenta aparecerán aquí." />}
            <AppButton secondary title="Actualizar cuentas" disabled={team.loading} onPress={team.refresh} />
          </> : null}
        </> : null}
      </ScrollView>
    </View>
  </AppScreen>;
}

const styles = StyleSheet.create({
  // Bloqueo en móvil
  restrictedView: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  restrictedCard: {
    backgroundColor: '#FFFFFF', borderRadius: 24, padding: 30, width: '100%', maxWidth: 380,
    alignItems: 'stretch', gap: 14, borderWidth: 1, borderColor: UI.border, ...cardShadow,
  },
  restrictedIcon: { width: 64, height: 64, borderRadius: 22, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  restrictedEmoji: { fontSize: 30, lineHeight: 38 },
  restrictedTitle: { textAlign: 'center' },
  restrictedSub: { textAlign: 'center', color: UI.muted, marginBottom: 8 },

  // Layout de escritorio
  desktopLayout: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 250, maxWidth: 250, flexGrow: 0, flexShrink: 0, backgroundColor: UI.surface, borderRightWidth: 1, borderRightColor: UI.border },
  sidebarContent: { padding: 20, gap: 10, flexGrow: 1 },
  sidebarBrand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: UI.border },
  sidebarLogo: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  sidebarLogoText: { fontSize: 22, lineHeight: 28, color: UI.primaryDark },
  sidebarTitle: { color: UI.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, marginTop: 10, marginBottom: 2 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderRadius: 14, paddingHorizontal: 14 },
  navItemActive: { backgroundColor: UI.primary },
  navItemIcon: { fontSize: 18, lineHeight: 24, color: UI.muted },
  navItemText: { fontSize: 15, fontWeight: '700', color: UI.ink },
  navItemTextActive: { color: '#FFFFFF' },
  sidebarFoot: { marginTop: 'auto', gap: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: UI.border },
  mainContent: { flex: 1, minWidth: 0 },
  mainContentInner: { padding: 24, paddingBottom: 40, gap: 20 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  vehicleHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  vehicleIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 22, lineHeight: 28 },
  person: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },

  barRow: { gap: 6 },  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: UI.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  incidenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  incidenceCount: { textAlign: 'right' },
  recordHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  recordBody: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumbnail: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#E6EBF3' },

  // Reportes
  reportCard: { padding: 14 },
  reportRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  reportIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FEF0DE', alignItems: 'center', justifyContent: 'center' },
  reportEmoji: { fontSize: 20, lineHeight: 26 },

  // Acciones de registros y reportes
  dispatchInfo: { backgroundColor: UI.input, borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 8 },
  actionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },

  // Modal de detalle
  modalOverlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%', backgroundColor: UI.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: UI.border, paddingTop: 8,
  },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: UI.border, marginBottom: 6 },
  sheetContent: { paddingHorizontal: 18, paddingBottom: 18, gap: 12 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  detailGrid: { gap: 8, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  detailLabel: { minWidth: 110, color: UI.muted },
  detailValue: { flex: 1, textAlign: 'right', color: UI.ink },
  detailItemRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  detailPhoto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: '#E6EBF3' },
  detailNoPhoto: {
    alignItems: 'center', paddingVertical: 24, backgroundColor: UI.input,
    borderRadius: 14, borderWidth: 1, borderColor: UI.border,
  },
});

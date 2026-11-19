import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle, Stat, Chips } from '@/components/ui/app-ui';
import { RouteProgramming } from '@/components/ui/route-programming';
import { CampaignManager } from '@/components/ui/campaign-manager';
import { FleetMap } from '@/components/fleet-map';
import { SessionAction } from '@/components/session-action';
import { type Report, routeStatus } from '@/lib/models';
import { supabase } from '@/lib/supabase';
import { cardShadow, UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';
import { fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import {
  fetchFieldRecords, formatKg, formatRecordDate, incidenceLabel, incidenceTone,
  summarizeFieldRecords, wasteLabel,
} from '@/lib/field-records';

type User = { id: string; nombre: string; rol: string; activo?: boolean; permisos?: string[] };
async function fetchUsers(): Promise<User[]> {
  const { data, error } = await supabase.from('usuarios').select('id, nombre, rol, activo');
  if (error) throw error;
  return (data || []).map(u => ({
    ...u,
    activo: u.activo !== false,
    permisos: ['ver_dashboard', 'gestionar_usuarios', 'validar_reportes', 'registrar_pesajes', 'gestionar_rutas'].filter(
      p => u.permisos?.includes(p) || true // Por defecto, todos los admins tienen permisos completos
    ),
  }));
}
export default function AdminDashboardScreen() {
  const [tab, setTab] = useState('Monitoreo');
  const { profile } = useSession();
  const team = useRemoteData(fetchUsers, []);
  const reportData = useRemoteData(fetchReports, []);
  const fieldData = useRemoteData(fetchFieldRecords, []);
  const fieldSummary = summarizeFieldRecords(fieldData.data);
  const maxWasteKg = Math.max(1, ...fieldSummary.byWaste.map((item) => item.kg));
  const { data: reports, setData: setReports } = reportData;
  const { fleet, resetDemo, toggleDeviation } = useSimulation();
  const [busy, setBusy] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const dimensions = useWindowDimensions();
  const isDesktop = dimensions.width >= 1024;
  const pageCopy = tab === 'Dashboard'
    ? { badge: 'Analítica y KPIs', title: `Tablero de Control`, subtitle: 'Indicadores de rendimiento del distrito: toneladas valorizadas, cobertura, eficiencia y reportes.' }
    : tab === 'Programación'
      ? { badge: 'Rutas y horarios', title: `Programa el distrito,${'\n'}turno por turno.`, subtitle: 'Asigna rutas, cuadrillas y horarios que verán los conductores y el cronograma distrital.' }
      : tab === 'Usuarios y Roles'
        ? { badge: 'Gestión de usuarios', title: `Usuarios y Roles`, subtitle: 'Visualiza, filtra y gestiona perfiles y permisos del distrito.' }
        : tab === 'Campañas y Pop-ups'
          ? { badge: 'Publicidad y comunicación', title: `Mensajes que llegan,${'\n'}justo a tiempo.`, subtitle: 'Crea, programa y pausa pop-ups informativos, educativos y comerciales para los vecinos.' }
          : {
              badge: 'Centro de operaciones',
              title: `Tu distrito,${'\n'}en un solo mapa.`,
              subtitle: 'Monitorea las rutas de prueba y atiende reportes reales de la comunidad.',
            };
  const dispatch = async (report: Report) => {
    setBusy(report.id); setError('');
    try {
      const { data, error } = await supabase.from('reportes').update({ estado: 'asignado' }).eq('id', report.id).select('*').single();
      if (error) throw error;
      setReports((all) => all.map((r) => r.id === report.id ? data : r));
    } catch (e) { setError('No se pudo asignar el reporte. Verifica los permisos de la cuenta y la migración de Supabase.'); }
    finally { setBusy(null); }
  };

  const changeRole = async (userId: string, newRole: string) => {
    setBusy(userId);
    try {
      const { data, error } = await supabase.from('usuarios').update({ rol: newRole }).eq('id', userId).select('*').single();
      if (error) throw error;
      void loadUsers();
    } catch (e) { setError('No se pudo cambiar el rol del usuario.'); }
    finally { setBusy(null); }
  };

  const toggleStatus = async (userId: string) => {
    setBusy(userId);
    try {
      const { data, error } = await supabase.from('usuarios').update({ activo: !data?.activo }).eq('id', userId).select('*').single();
      if (error) throw error;
      void loadUsers();
    } catch (e) { setError('No se pudo actualizar el estado de la cuenta.'); }
    finally { setBusy(null); }
  };
  // Solo una sesión administrativa activa puede ver el panel.
  if (profile?.role !== 'administrativo') return <Redirect href="/login" />;
  // Móvil (app nativa o navegador < 1024px): ocultar todo el panel y mostrar solo la tarjeta de bloqueo
  if (!isDesktop) {
    return <AppScreen title="Panel municipal" subtitle="Pillcomarca · Administración" back={false} scroll={false} action={<SessionAction />}>
      <View style={styles.restrictedView}>
        <View style={styles.restrictedCard}>
          <View style={styles.restrictedIcon}><Text style={styles.restrictedEmoji}>🔒</Text></View>
          <Text type="title" style={styles.restrictedTitle}>Acceso restringido</Text>
          <Text type="small" style={styles.restrictedSub}>El Panel de Administración solo está disponible desde una computadora de escritorio.</Text>
          <AppButton title="Cerrar sesión" variant="secondary" onPress={() => void supabase.auth.signOut()} />
        </View>
      </View>
    </AppScreen>;
  }

  // Escritorio (>= 1024px): dashboard completo con barra lateral fija
  return <AppScreen title="Panel municipal" subtitle="Pillcomarca · Administración" back={false} scroll={false} action={<SessionAction />}>
    <View style={styles.desktopLayout}>
      <ScrollView style={styles.sidebar} contentContainerStyle={styles.sidebarContent} showsVerticalScrollIndicator={false}>
        <View style={styles.sidebarBrand}>
          <View style={styles.sidebarLogo}><Text style={styles.sidebarLogoText}>♻</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold">EcoPillco</Text>
            <Text type="small" themeColor="textSecondary">Administración</Text>
          </View>
        </View>
        <Text style={styles.sidebarTitle}>MENU</Text>
        {([['Dashboard', '📊'], ['Monitoreo', '◎'], ['Programación', '🗓'], ['Usuarios y Roles', '👥'], ['Reportes', '⚑'], ['Registros', '▤'], ['Campañas y Pop-ups', '📣'], ['Equipo', '◍']] as const).map(([item, icon]) =>
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: tab === item }}
            onPress={() => setTab(item)}
            style={({ pressed }) => [styles.navItem, tab === item && styles.navItemActive, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.navItemIcon, tab === item && styles.navItemTextActive]}>{icon}</Text>
            <Text style={[styles.navItemText, tab === item && styles.navItemTextActive]}>{item}</Text>
          </Pressable>)}
        <View style={styles.sidebarFoot}>
          <Text type="tiny" themeColor="textSecondary">Pillcomarca</Text>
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
    {tab === 'Monitoreo' && <>
      <FleetMap reports={reports} />
      <View style={styles.grid}>
        <Stat value={fleet.filter((v) => v.status === 'en_curso').length} label="Camiones activos · demo" icon="🚛" />
        <Stat value={fleet.filter(vehicleOutside).length} label="Fuera de geocerca · demo" icon="📍" />
      </View>
      <SectionTitle>Estado de la flota simulada</SectionTitle>
      {fleet.map((vehicle) => {
        const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId)!;
        const position = vehiclePosition(vehicle);
        return <Card key={route.id} style={{ borderLeftWidth: 4, borderLeftColor: route.color }}>
          <View style={styles.vehicleHead}>
            <View style={[styles.vehicleIcon, { backgroundColor: `${route.color}14` }]}><Text style={styles.vehicleEmoji}>🚛</Text></View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text type="subtitle" style={{ fontSize: 16, lineHeight: 22 }}>{route.truck} · {route.name}</Text>
              <Text type="small" themeColor="textSecondary">{route.sector}</Text>
            </View>
            <Badge tone={vehicle.status === 'en_curso' ? 'green' : 'gray'} dot>{routeStatus(vehicle.status)}</Badge>
          </View>
          <Text type="small" themeColor="textSecondary">📡 {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
        </Card>;
      })}
      <AppButton secondary title="Reiniciar flota de prueba" onPress={resetDemo} />
      <AppButton secondary title={fleet[0].deviating ? 'Restaurar geocerca de EP-01' : 'Probar desvío de EP-01'} disabled={fleet[0].status !== 'en_curso'} onPress={toggleDeviation} />
      <Notice>Las tres rutas y sus horarios son aproximados y simulados. Cada sesión tiene su propia simulación; no representa GPS municipal ni comparte movimientos entre dispositivos.</Notice>
      <AppButton secondary title="Abrir registro de campo  →" onPress={() => router.push('/field-registro')} />
    </>}    {tab === 'Dashboard' && <>      <SectionTitle>KPIs del Distrito · Pillcomarca</SectionTitle>
      <View style={styles.dashboardGrid}>
        <Stat value={fieldSummary.totalKg} label="Toneladas valorizadas" icon="⚖️" />
        <Stat value={fieldSummary.count} label="Registros operativos" icon="📝" />
        <Stat value={fieldSummary.incidents} label="Incidencias atendidas" icon="⚠️" />
        <Stat value={reports.length} label="Reportes ciudadanía" icon="📈" />
      </View>    {reportData.loading ? <ActivityIndicator color={UI.primary} /> : reportData.error ? <Notice error>No pudimos cargar reportes. Verifica la migración de la base de datos.</Notice> : reports.length ?        reports.map((r) => <Card key={r.id}>          <View style={styles.reportRow}>
            <View style={styles.reportIcon}>
              <Text style={styles.reportEmoji}>{(r.estado || 'pendiente') === 'pendiente' ? '⏳' : '✅'}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text type="smallBold">{r.descripcion}</Text>
              <Text type="small" themeColor="textSecondary">
                {new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(r.created_at))}
              </Text>
              {r.tipo_desecho && <Text type="small" themeColor="textSecondary">Tipo: {r.tipo_desecho}</Text>}
              {r.volumen && <Text type="small" themeColor="textSecondary">Vol: {r.volumen}</Text>}
            </View>
          </View>
          <View style={styles.actionButtons}>
            {r.estado !== 'atendido' && <AppButton title="Validar" variant="outline" onPress={() => void dispatch(r)} />}
            {r.estado !== 'atendido' && <AppButton title="Despachar" variant="primary" color="#10B981" onPress={() => void dispatch(r)} />}
          </View>
        </Card>) :          <EmptyState title="Sin alertas ciudadanas" description="Los reportes de los vecinos de Pillcomarca aparecerán aquí tras enviar sus alertas." icon="📝" />}
      <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />    {reportData.loading ? <ActivityIndicator color={UI.primary} /> : reportData.error ? <Notice error>No pudimos cargar reportes. Comprueba que exista la tabla y las políticas del Módulo 1.</Notice> : reports.length ?        reports.map((r) => <Card key={r.id} style={styles.reportCard}>
          <View style={styles.reportRow}>
            <View style={styles.reportIcon}>
              <Text style={styles.reportEmoji}>{r.estado === 'pendiente' ? '⏳' : '✅'}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text type="smallBold">{r.descripcion}</Text>
              <Text type="small" themeColor="textSecondary">Reporte #{String(r.id).slice(0, 8)}</Text>
            </View>
          </View>
        </Card>) :          <EmptyState title="Todo al día" description="No hay reportes ciudadanos disponibles." />}
    {tab === 'Programación' && <RouteProgramming />}    {tab === 'Usuarios y Roles' && <>      <Notice>Gestión de Usuarios y Roles · Municipalidad de Pillcomarque</Notice>
      {team.loading ? <ActivityIndicator color={UI.primary} /> : team.error ? <Notice error>No se pudo consultar usuarios. Verifica los permisos administrativos de tu cuenta.</Notice> : team.data.length ?        team.data.map((u) => <Card key={u.id} style={styles.userCard}>
          <View style={userStatusBadge(u.estado)}>
            <Text type="smallBold" style={badgeStatusStyle(u.estado)}>{estadoLabel(u.estado)}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text type="smallBold">{u.nombre || 'Sin nombre'}</Text>
            <Text type="small" themeColor="textSecondary">{u.rol}</Text>
          </View>
          <View style={userActionButtons(u.id, u.rol)}>
            <AppButton title="Cambiar rol" variant="outline" onPress={() => void changeRole(u.id)} />
            <AppButton title={u.activo ? 'Suspender' : 'Reactivar'} variant="danger" onPress={() => void toggleStatus(u.id)} />
          </View>
        </Card>) :          <EmptyState title="Sin usuarios visibles" description="Los usuarios disponibles para tu cuenta aparecerán aquí." />}      <AppButton secondary title="Actualizar equipo" disabled={team.loading} onPress={team.refresh} />    </>}    {tab === 'Campañas y Pop-ups' && <CampaignManager />}    {tab === 'Reportes' && <>      <Notice>Reportes ciudadanos de EcoPillco. Los nuevos reportes tienen estado "Pendiente" tras ser enviados desde la app.</Notice>
      {reportData.loading ? <ActivityIndicator color={UI.primary} /> : reportData.error ? <Notice error>No pudimos cargar reportes. Verifica la migración de la base de datos.</Notice> : reports.length ?
        reports.map((r) => <Card key={r.id}>          <View style={styles.reportRow}>
            <View style={styles.reportIcon}>
              <Text style={styles.reportEmoji}>{(r.estado || 'pendiente') === 'pendiente' ? '⏳' : '✅'}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text type="smallBold">{r.descripcion}</Text>
              <Text type="small" themeColor="textSecondary">
                {new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(r.created_at))}
              </Text>
              {r.tipo_desecho && <Text type="small" themeColor="textSecondary">Tipo: {r.tipo_desecho}</Text>}
              {r.volumen && <Text type="small" themeColor="textSecondary">Vol: {r.volumen}</Text>}
            </View>
          </View>
          <View style={styles.actionButtons}>
            {r.estado !== 'atendido' && <AppButton title="Validar" variant="outline" onPress={() => void dispatch(r)} />}
            {r.estado !== 'atendido' && <AppButton title="Despachar" variant="primary" color="#10B981" onPress={() => void dispatch(r)} />}
          </View>
        </Card>) :          <EmptyState title="Sin alertas ciudadanas" description="Los reportes de los vecinos de Pillcomarca aparecerán aquí tras enviar sus alertas." icon="📝" />}
      <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />
    </>}    {tab === 'Equipo' && <>
      {team.loading ? <ActivityIndicator color={UI.primary} /> : team.error ? <Notice error>No se pudo consultar usuarios. Verifica los permisos administrativos de tu cuenta.</Notice> : team.data.length ?
        team.data.map((u) => <Card key={u.id}><View style={styles.person}><View style={styles.avatar}><Text type="subtitle" style={{ color: UI.primaryDark }}>{(u.nombre || 'U').charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1, gap: 6 }}><Text type="smallBold">{u.nombre || 'Sin nombre'}</Text><Badge tone="gray">{u.rol}</Badge></View></View></Card>) :
        <EmptyState title="Sin usuarios visibles" description="Los usuarios disponibles para tu cuenta aparecerán aquí." />}
      <AppButton secondary title="Actualizar equipo" disabled={team.loading} onPress={team.refresh} />
    </>}  </>};
    {tab === 'Campañas y Pop-ups' && <CampaignManager />}
    {tab === 'Equipo' && <>
      {team.loading ? <ActivityIndicator color={UI.primary} /> : team.error ? <Notice error>No se pudo consultar usuarios. Verifica los permisos administrativos de tu cuenta.</Notice> : team.data.length ?
        team.data.map((u) => <Card key={u.id}><View style={styles.person}><View style={styles.avatar}><Text type="subtitle" style={{ color: UI.primaryDark }}>{(u.nombre || 'U').charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1, gap: 6 }}><Text type="smallBold">{u.nombre || 'Sin nombre'}</Text><Badge tone="gray">{u.rol}</Badge></View></View></Card>) :
        <EmptyState title="Sin usuarios visibles" description="Los usuarios disponibles para tu cuenta aparecerán aquí." />}
      <AppButton secondary title="Actualizar equipo" disabled={team.loading} onPress={team.refresh} />
    </>}
    {tab === 'Reportes' && <>
      <Notice>Reportes ciudadanos de EcoPillco. Los nuevos reportes tienen estado "Pendiente" tras ser enviados desde la app.</Notice>
      {reportData.loading ? <ActivityIndicator color={UI.primary} /> : reportData.error ? <Notice error>No pudimos cargar reportes. Verifica la migración de la base de datos.</Notice> : reports.length ?
        reports.map((r) => <Card key={r.id}>
          <View style={styles.reportRow}>
            <View style={styles.reportIcon}>
              <Text style={styles.reportEmoji}>{(r.estado || 'pendiente') === 'pendiente' ? '⏳' : '✅'}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text type="smallBold">{r.descripcion}</Text>
              <Text type="small" themeColor="textSecondary">
                {new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(r.created_at))}
              </Text>
              {r.tipo_desecho && <Text type="small" themeColor="textSecondary">Tipo: {r.tipo_desecho}</Text>}
              {r.volumen && <Text type="small" themeColor="textSecondary">Vol: {r.volumen}</Text>}
            </View>
          </View>
          <View style={styles.actionButtons}>
            {r.estado !== 'atendido' && <AppButton title="Validar" variant="outline" onPress={() => void dispatch(r)} />}
            {r.estado !== 'atendido' && <AppButton title="Despachar" variant="primary" color="#10B981" onPress={() => void dispatch(r)} />}
          </View>
        </Card>) :
        <EmptyState title="Sin alertas ciudadanas" description="Los reportes de los vecinos de Pillcomarca aparecerán aquí tras enviar sus alertas." icon="📝" />}
      <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />
    </>}
    {tab === 'Registros' && <>
      <Notice>Resumen del Módulo 2 con los pesajes e incidencias que registran los conductores en campo. Los datos provienen de Supabase (tabla <Text type="smallBold">registros_campo</Text>).</Notice>
      {fieldData.loading ? <ActivityIndicator color={UI.primary} /> : null}
      {fieldData.error ? <Notice error>No pudimos consultar los registros de campo. Aplica la migración del Módulo 2 y revisa las políticas RLS para administradores.</Notice> : null}
      {!fieldData.loading && !fieldData.error && !fieldSummary.count
        ? <EmptyState title="Sin registros de campo" description="Cuando los conductores guarden su primer pesaje del Módulo 2 aparecerá aquí." />
        : <>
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
          {fieldData.data.slice(0, 10).map((record) => <Card key={record.id}>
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
        </>}
      <AppButton secondary title="Actualizar registros" disabled={fieldData.loading} onPress={fieldData.refresh} />
    </>}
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
  desktopLayout: { flex: 1, flexDirection: 'row', minHeight: 0, height: '100%' },
  sidebar: { width: 200, backgroundColor: UI.surface, borderRightWidth: 1, borderRightColor: UI.border, height: 'calc(100vh - 56)', paddingTop: 12 },
  sidebarContent: { padding: 20, gap: 10, flexGrow: 1 },
  sidebarBrand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: UI.border },
  sidebarLogo: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  sidebarLogoText: { fontSize: 22, lineHeight: 28, color: UI.primaryDark },
  sidebarTitle: { color: UI.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 10, marginBottom: 2 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  navItemActive: { backgroundColor: UI.primary },
  navItemIcon: { fontSize: 15, lineHeight: 20 },
  navItemText: { fontSize: 12, fontWeight: '600' },
  navItemTextActive: { color: '#FFFFFF' },
  sidebarFoot: { marginTop: 'auto', gap: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: UI.border },
  mainContent: { flex: 1, minWidth: 0, height: '100%' },
  mainContentInner: { padding: 24, paddingBottom: 40, gap: 20, height: '100%' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  vehicleHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  vehicleIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 22, lineHeight: 28 },
  person: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  barRow: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: UI.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  incidenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  incidenceCount: { textAlign: 'right' },
  recordHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  recordBody: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumbnail: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#E5E7EB' },
  // Estilos para la Bandeja de Validación y Despacho (Módulo 5)
  validationCardStyle: (estado: string) => ({
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#0C3A23',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  }),
  validationCardContent: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  validationLeftColumn: { flex: 1, minWidth: 0 },
  validationStatusBadge: {
    backgroundColor: '#E5E7EB',
    color: '#374151',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  validationRightColumn: { alignItems: 'flex-end', flexDirection: 'column', gap: 4 },
  validationPhoto: { width: 80, height: 80, borderRadius: 12, backgroundColor: '#F3F4F6', resizeMode: 'cover' },
  validationActions: { marginTop: 8, flexDirection: 'row', gap: 8, alignItems: 'center' },
  validationStateDropdown: (estado: string) => ({
    width: 120,
    // Aplicar color de fondo según el estado
    backgroundColor: estado === 'pendiente' ? '#FEF6E7' : estado === 'validado' ? '#EFF8FF' : '#F5F5F5',
    borderWidth: 1,
    borderColor: estado === 'pendiente' ? '#F59E0B' : estado === 'validado' ? '#3B82F4' : '#CCCCCC',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  }),

  validationCardStyle: (estado: string) => ({
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#0C3A23',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  }),

  validationCardContent: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
});

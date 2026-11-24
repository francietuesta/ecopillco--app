import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle, Stat, Chips } from '@/components/ui/app-ui';
import { RouteProgramming } from '@/components/ui/route-programming';
import { CampaignManager } from '@/components/ui/campaign-manager';
import { SegregationRegistry } from '@/components/ui/segregation-registry';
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
  summarizeFieldRecords, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import {
  ADMIN_PERMISSIONS, DEMO_FIELD_RECORDS, DEMO_REPORTS, DEMO_USERS, type AdminUser,
} from '@/lib/demo-admin';
import { loadSupportRequests } from '@/lib/support-requests';

type User = AdminUser;

/** Resultado de carga: filas reales o respaldo de demostración. */
type LoadResult<T> = { items: T[]; demo: boolean };

const TABS = [
  { label: 'Dashboard', icon: '📊' },
  { label: 'Monitoreo', icon: '◎' },
  { label: 'Programación', icon: '🗓' },
  { label: 'Usuarios y Roles', icon: '👥' },
  { label: 'Reportes', icon: '⚑' },
  { label: 'Registros', icon: '▤' },
  { label: 'Segregación', icon: '♻️' },
  { label: 'Campañas y Pop-ups', icon: '📣' },
  { label: 'Equipo', icon: '◍' },
] as const;

type TabId = typeof TABS[number]['label'];

const ROLES = [
  { id: 'ciudadano', label: 'Ciudadano' },
  { id: 'conductor', label: 'Conductor' },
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
  Reportes: {
    badge: 'Alertas ciudadanas',
    title: 'Reportes de la comunidad',
    subtitle: 'Valida y despacha las alertas que envían los vecinos desde la app.',
  },
  Registros: {
    badge: 'Módulo 2 · trabajo de campo',
    title: 'Pesajes e incidencias',
    subtitle: 'Resumen de lo que registran los conductores durante la jornada de recolección.',
  },
  Segregación: {
    badge: 'Módulo 8 · segregación en origen',
    title: 'Vecinos empadronados',
    subtitle: 'Agrega, da de baja o quita a los vecinos que separan residuos en casa y reciben un código QR.',
  },
  'Campañas y Pop-ups': {
    badge: 'Publicidad y comunicación',
    title: 'Mensajes que llegan,\njusto a tiempo.',
    subtitle: 'Crea, programa y pausa pop-ups informativos, educativos y comerciales para los vecinos.',
  },
  Equipo: {
    badge: 'Talento municipal',
    title: 'Equipo del distrito',
    subtitle: 'Personal registrado en EcoPillco y su rol dentro de la operación.',
  },
};

function reportDate(value?: string) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

function roleLabel(role: string) {
  return ROLES.find((item) => item.id === role)?.label ?? role;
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

export default function AdminDashboardScreen() {
  const [tab, setTab] = useState<TabId>('Monitoreo');
  const { profile, signOut } = useSession();
  const team = useRemoteData(loadUsers, { items: [] as User[], demo: false });
  const reportData = useRemoteData(loadReports, { items: [] as Report[], demo: false });
  const fieldData = useRemoteData(loadFieldRecords, { items: [] as FieldRecord[], demo: false });
  const users = team.data.items;
  const reports = reportData.data.items;
  const records = fieldData.data.items;
  const demoData = team.data.demo || reportData.data.demo || fieldData.data.demo;
  const fieldSummary = summarizeFieldRecords(records);
  const maxWasteKg = Math.max(1, ...fieldSummary.byWaste.map((item) => item.kg));
  const { fleet, resetDemo, toggleDeviation } = useSimulation();
  const [busy, setBusy] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const [pendingHelp, setPendingHelp] = useState(0);
  const dimensions = useWindowDimensions();
  const isDesktop = dimensions.width >= 1024;
  const pageCopy = PAGE_COPY[tab];

  useEffect(() => {
    let active = true;
    void loadSupportRequests().then(({ items }) => {
      if (active) setPendingHelp(items.filter((item) => item.estado === 'pendiente').length);
    });
    return () => { active = false; };
  }, []);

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

  const changeRole = async (userId: string, newRole: string) => {
    setBusy(userId); setError('');
    if (team.data.demo) {
      team.setData((current) => ({
        ...current,
        items: current.items.map((item) => item.id === userId ? { ...item, rol: newRole } : item),
      }));
      setBusy(null);
      return;
    }
    try {
      const { error } = await supabase.from('usuarios').update({ rol: newRole }).eq('id', userId);
      if (error) throw error;
      team.refresh();
    } catch {
      setError('No se pudo cambiar el rol del usuario.');
    } finally {
      setBusy(null);
    }
  };

  const toggleStatus = async (user: User) => {
    setBusy(user.id); setError('');
    if (team.data.demo) {
      team.setData((current) => ({
        ...current,
        items: current.items.map((item) => item.id === user.id ? { ...item, activo: !item.activo } : item),
      }));
      setBusy(null);
      return;
    }
    try {
      const { error } = await supabase.from('usuarios').update({ activo: !user.activo }).eq('id', user.id);
      if (error) throw error;
      team.refresh();
    } catch {
      setError('No se pudo actualizar el estado de la cuenta.');
    } finally {
      setBusy(null);
    }
  };

  // Solo una sesión administrativa activa puede ver el panel.
  if (profile?.role !== 'administrativo') return <Redirect href="/login" />;

  // Móvil (app nativa o navegador < 1024px): ocultar todo el panel y mostrar solo la tarjeta de bloqueo
  if (!isDesktop) {
    return <AppScreen title="Panel municipal" subtitle="Pillcomarca · Administración" back onBack={leavePanel} scroll={false} action={<SessionAction />}>
      <View style={styles.restrictedView}>
        <View style={styles.restrictedCard}>
          <View style={styles.restrictedIcon}><Text style={styles.restrictedEmoji}>🔒</Text></View>
          <Text type="title" style={styles.restrictedTitle}>Acceso restringido</Text>
          <Text type="small" style={styles.restrictedSub}>El Panel de Administración solo está disponible desde una computadora de escritorio.</Text>
          <AppButton icon="🔔" title="Avisos masivos" onPress={() => router.push('/notifications')} />
          <AppButton icon="💡" variant="outline" title="Centro de ayuda" onPress={() => router.push('/help-tutorials')} />
          <AppButton title="Cerrar sesión" variant="secondary" onPress={() => void signOut()} />
        </View>
      </View>
    </AppScreen>;
  }

  const reportsList = (limit?: number) => {
    const items = typeof limit === 'number' ? reports.slice(0, limit) : reports;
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
          {r.tipo_desecho ? <Text type="small" themeColor="textSecondary">Tipo: {r.tipo_desecho}</Text> : null}
          {r.volumen ? <Text type="small" themeColor="textSecondary">Volumen: {r.volumen}</Text> : null}
        </View>
        <Badge tone={r.estado === 'atendido' ? 'green' : 'amber'}>{r.estado || 'pendiente'}</Badge>
      </View>
      <View style={styles.actionButtons}>
        {r.estado !== 'atendido' ? <>
          <AppButton compact variant="outline" title="Validar" loading={busy === r.id} onPress={() => void updateReport(r, 'validado')} />
          <AppButton compact variant="primary" color="#F28A1E" title="Despachar" loading={busy === r.id} onPress={() => void updateReport(r, 'atendido')} />
        </> : null}
      </View>
    </Card>);
  };

  // Escritorio (>= 1024px): dashboard completo con barra lateral fija
  return <AppScreen title="Panel municipal" subtitle="Pillcomarca · Administración" back onBack={leavePanel} scroll={false} action={<SessionAction />}>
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
        {TABS.map((item) =>
          <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: tab === item.label }}
            onPress={() => setTab(item.label)}
            style={({ pressed }) => [styles.navItem, tab === item.label && styles.navItemActive, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.navItemIcon, tab === item.label && styles.navItemTextActive]}>{item.icon}</Text>
            <Text style={[styles.navItemText, tab === item.label && styles.navItemTextActive]}>{item.label}</Text>
          </Pressable>)}
        <View style={styles.sidebarFoot}>
          <Text style={styles.sidebarTitle}>MÓDULO 7</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/notifications')}
            style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.85 }]}>
            <Text style={styles.navItemIcon}>📣</Text>
            <Text style={styles.navItemText}>Avisos masivos</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/help-tutorials')}
            accessibilityLabel={pendingHelp ? `Centro de ayuda, ${pendingHelp} solicitud(es) pendiente(s)` : 'Centro de ayuda'}
            style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.85 }]}>
            <Text style={styles.navItemIcon}>💡</Text>
            <Text style={[styles.navItemText, { flex: 1 }]}>Centro de ayuda</Text>
            {pendingHelp ? <Badge tone="amber" dot>{pendingHelp}</Badge> : null}
          </Pressable>
          <Text type="small" themeColor="textSecondary" style={{ marginTop: 8 }}>Municipalidad Distrital de Pillcomarca</Text>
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

        {tab === 'Monitoreo' ? <>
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
        </> : null}

        {tab === 'Dashboard' ? <>
          <SectionTitle>KPIs del Distrito · Pillcomarca</SectionTitle>
          <View style={styles.grid}>
            <Stat value={formatKg(fieldSummary.totalKg)} label="kg valorizados" icon="⚖️" />
            <Stat value={fieldSummary.count} label="Registros operativos" icon="📝" />
            <Stat value={fieldSummary.incidents} label="Incidencias atendidas" icon="⚠️" />
            <Stat value={reports.length} label="Reportes ciudadanía" icon="📈" />
          </View>
          <SectionTitle action={<Badge tone="gray">{reports.length} en total</Badge>}>Últimos reportes</SectionTitle>
          {reportsList(5)}
          <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />
        </> : null}

        {tab === 'Programación' ? <RouteProgramming /> : null}

        {tab === 'Usuarios y Roles' ? <>
          <Notice>{team.data.demo
            ? 'Estás viendo usuarios de demostración porque la tabla usuarios aún no existe en Supabase. Cambia roles y suspende cuentas para probar la pantalla.'
            : 'Los cambios de rol y estado se guardan en Supabase (tabla usuarios).'}</Notice>
          {team.loading ? <ActivityIndicator color={UI.primary} />
            : users.length ? users.map((u) => <Card key={u.id} style={styles.userCard}>
              <View style={styles.userHead}>
                <View style={styles.avatar}>
                  <Text type="subtitle" style={{ color: UI.primaryDark }}>{(u.nombre || 'U').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text type="smallBold">{u.nombre || 'Sin nombre'}</Text>
                  <Text type="small" themeColor="textSecondary">{roleLabel(u.rol)}</Text>
                </View>
                <Badge tone={u.activo ? 'green' : 'gray'} dot>{u.activo ? 'Activa' : 'Suspendida'}</Badge>
              </View>
              <View style={styles.roleBlock}>
                <Text type="small" themeColor="textSecondary">Rol asignado</Text>
                <Chips values={ROLES.map((role) => role.label)} value={roleLabel(u.rol)}
                  onChange={(label) => {
                    const next = ROLES.find((role) => role.label === label);
                    if (next && next.id !== u.rol) void changeRole(u.id, next.id);
                  }} />
              </View>
              <View style={styles.actionButtons}>
                <AppButton compact variant={u.activo ? 'danger' : 'secondary'}
                  title={u.activo ? 'Suspender cuenta' : 'Reactivar cuenta'}
                  loading={busy === u.id} onPress={() => void toggleStatus(u)} />
              </View>
            </Card>) : <EmptyState title="Sin usuarios visibles" description="Los usuarios disponibles para tu cuenta aparecerán aquí." />}
          <AppButton secondary title="Actualizar equipo" disabled={team.loading} onPress={team.refresh} />
        </> : null}

        {tab === 'Reportes' ? <>
          <Notice>Reportes ciudadanos de EcoPillco. Los nuevos reportes llegan con estado «pendiente» desde la app.</Notice>
          {reportsList()}
          <AppButton secondary title="Actualizar reportes" disabled={reportData.loading} onPress={reportData.refresh} />
        </> : null}

        {tab === 'Registros' ? <>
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
        </> : null}

        {tab === 'Campañas y Pop-ups' ? <CampaignManager /> : null}

        {tab === 'Segregación' ? <SegregationRegistry /> : null}

        {tab === 'Equipo' ? <>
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
          <AppButton secondary title="Actualizar equipo" disabled={team.loading} onPress={team.refresh} />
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

  barRow: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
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

  // Usuarios y roles
  userCard: { gap: 12 },
  userHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roleBlock: { gap: 6 },
  actionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
});

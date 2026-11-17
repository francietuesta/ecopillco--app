import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { SessionAction } from '@/components/session-action';
import { type Report, type Route } from '@/lib/models';
import { supabase } from '@/lib/supabase';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';

type User = { id: string; nombre: string; rol: string };
async function fetchDashboard(): Promise<{ users: User[]; reports: Report[]; routes: Route[] }> {
  const [u, p, r] = await Promise.all([supabase.from('usuarios').select('id, nombre, rol'), supabase.from('reportes').select('*'), supabase.from('rutas').select('*')]);
  if (u.error || p.error || r.error) throw u.error || p.error || r.error;
  return { users: u.data || [], reports: p.data || [], routes: r.data || [] };
}
export default function AdminDashboardScreen() {
  const [tab, setTab] = useState('Resumen');
  const { data: { users, reports, routes }, setData, loading, error: loadError, refresh: load } = useRemoteData(fetchDashboard, { users: [], reports: [], routes: [] });
  const [busy, setBusy] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const dispatch = async (report: Report) => {
    setBusy(report.id); setError('');
    try {
      const { data, error } = await supabase.from('reportes').update({ estado: 'asignado' }).eq('id', report.id).select('*').single();
      if (error) throw error;
      setData((all) => ({ ...all, reports: all.reports.map((r) => r.id === report.id ? data : r) }));
    } catch { setError('No se pudo cambiar el estado del reporte. Verifica los permisos y estados admitidos en Supabase.'); }
    finally { setBusy(null); }
  };
  const metrics = [
    { label: 'Rutas en curso', value: routes.filter((r) => r.estado === 'en_curso').length, icon: '↗' },
    { label: 'Rutas completadas', value: routes.filter((r) => r.estado === 'completada').length, icon: '✓' },
    { label: 'Reportes pendientes', value: reports.filter((p) => p.estado === 'pendiente').length, icon: '⚑' },
    { label: 'Usuarios visibles', value: users.length, icon: '◎' },
  ];
  return <AppScreen title="Panel municipal" subtitle="EcoPillco · Administración" back={false} action={<SessionAction />}>
    <View style={{ gap: 8 }}><Badge>Gestión de operaciones</Badge><Text type="title">Una visión clara{ '\n' }de tu distrito.</Text><Text type="small" themeColor="textSecondary">Rutas, equipo e incidencias en un solo lugar.</Text></View>
    <Chips values={['Resumen', 'Equipo', 'Incidencias']} value={tab} onChange={setTab} />
    {error ? <Notice error>{error}</Notice> : null}
    {loading ? <ActivityIndicator color={UI.primary} /> : loadError ? <><Notice error>No pudimos cargar el panel. Revisa tu conexión y los permisos de tu cuenta.</Notice><AppButton title="Volver a cargar" onPress={load} /></> : <>
      {tab === 'Resumen' && <><View style={styles.grid}>{metrics.map((m) => <Card key={m.label} style={styles.metric}>
        <Text style={{ color: UI.primary, fontSize: 24 }}>{m.icon}</Text><Text style={styles.number}>{m.value}</Text><Text type="small" themeColor="textSecondary">{m.label}</Text></Card>)}</View>
        <Notice>Indicadores calculados con los registros de Supabase disponibles para tu cuenta.</Notice>
        <SectionTitle>Herramientas operativas</SectionTitle><Card><Text type="subtitle">Registro de campo</Text><Text type="small" themeColor="textSecondary">Prepara los registros de pesaje y clasificación de residuos.</Text><AppButton secondary title="Abrir registro  →" onPress={() => router.push('/field-registro')} /></Card>
      </>}
      {tab === 'Equipo' && (users.length ? users.map((u) => <Card key={u.id}><View style={styles.person}><View style={styles.avatar}><Text type="subtitle" style={{ color: UI.primary }}>{(u.nombre || 'U').charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1, gap: 6 }}><Text type="smallBold">{u.nombre || 'Sin nombre'}</Text><Badge tone="gray">{u.rol}</Badge></View></View></Card>) : <EmptyState title="Sin usuarios visibles" description="Los usuarios que puedas consultar aparecerán aquí." />)}
      {tab === 'Incidencias' && (reports.length ? reports.map((r) => <Card key={r.id}><Badge tone={r.estado === 'pendiente' ? 'amber' : 'green'}>{r.estado.replace(/_/g, ' ')}</Badge><Text type="subtitle">{r.descripcion}</Text><Text type="small" themeColor="textSecondary">Reporte #{String(r.id).slice(0, 8)}</Text>
        {r.estado === 'pendiente' && <AppButton title="Marcar como asignado" loading={busy === r.id} disabled={busy !== null} onPress={() => void dispatch(r)} />}</Card>) : <EmptyState title="Todo al día" description="No hay incidencias disponibles para tu cuenta." />)}
      <AppButton secondary title="Actualizar datos" onPress={() => void load()} />
    </>}
  </AppScreen>;
}
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metric: { flexBasis: '44%', flexGrow: 1, gap: 8, padding: 16 },
  number: { fontSize: 34, lineHeight: 42, fontWeight: '800', letterSpacing: -1 },
  person: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
});

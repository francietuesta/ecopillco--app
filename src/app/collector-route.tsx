import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { CollectionMap, type Coordinate } from '@/components/collection-map';
import { SessionAction } from '@/components/session-action';
import { type Report, type Route, routeStatus } from '@/lib/models';
import { supabase } from '@/lib/supabase';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';

async function fetchJourney(): Promise<{ routes: Route[]; reports: Report[] }> {
  const [r, p] = await Promise.all([supabase.from('rutas').select('*'), supabase.from('reportes').select('*').eq('estado', 'pendiente')]);
  if (r.error || p.error) throw r.error || p.error;
  return { routes: r.data || [], reports: p.data || [] };
}

export default function CollectorRouteScreen() {
  const { data: { routes, reports }, setData, loading, error: loadError, refresh: load } = useRemoteData(fetchJourney, { routes: [], reports: [] });
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tracking, setTracking] = useState(false);
  const [position, setPosition] = useState<Coordinate | null>(null);
  const selected = routes.find((r) => r.id === selectedId) || routes[0];
  useEffect(() => {
    if (!tracking) return;
    let active = true; let subscription: Location.LocationSubscription | undefined;
    void (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!active) return;
      if (status !== 'granted') throw new Error('Activa el permiso de ubicación para visualizar tu posición.');
      const next = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 10 },
        (loc) => { if (active) setPosition(loc.coords); },
        () => { if (active) { setError('Se interrumpió el GPS. Puedes volver a activarlo.'); setTracking(false); } });
      if (active) subscription = next; else next.remove();
    })().catch((e) => { if (active) { setError(e instanceof Error ? e.message : 'No se pudo activar el GPS.'); setTracking(false); } });
    return () => { active = false; subscription?.remove(); };
  }, [tracking]);
  const update = async (status: string) => {
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data, error } = await supabase.from('rutas').update({ estado: status }).eq('id', selected.id).select('*').single();
      if (error) throw error;
      setData((all) => ({ ...all, routes: all.routes.map((r) => r.id === selected.id ? data : r) })); setNotice(`Ruta actualizada: ${routeStatus(status)}.`);
    } catch { setError('No se pudo actualizar la ruta. Inténtalo nuevamente.'); }
    finally { setBusy(false); }
  };
  return <AppScreen title="Mi jornada" subtitle="EcoPillco · Conductor" back={false} action={<SessionAction />}>
    <Card style={{ backgroundColor: UI.tint }}><Badge>Panel operativo</Badge><Text type="title">Cada ruta cuenta.</Text><Text type="small" themeColor="textSecondary">Consulta tu recorrido y mantén actualizado el estado de la recolección.</Text></Card>
    {error ? <Notice error>{error}</Notice> : null}{notice ? <Notice>{notice}</Notice> : null}
    {loadError && <><Notice error>No pudimos cargar la jornada. Revisa tu conexión e inténtalo de nuevo.</Notice><AppButton title="Reintentar" onPress={load} /></>}
    {loading ? <ActivityIndicator color={UI.primary} /> : <>
      <SectionTitle>Rutas disponibles</SectionTitle>
      {routes.length ? routes.map((r) => <Pressable key={r.id} accessibilityRole="button" accessibilityState={{ selected: r.id === selected?.id }} disabled={busy} onPress={() => { setSelectedId(r.id); setNotice(''); }}>
        <Card style={{ borderWidth: 1.5, borderColor: selected?.id === r.id ? UI.accent : 'transparent' }}><Badge tone={r.estado === 'en_curso' ? 'green' : 'gray'}>{routeStatus(r.estado)}</Badge><Text type="smallBold">{r.nombre || 'Ruta sin nombre'}</Text></Card>
      </Pressable>) : <EmptyState title="No hay rutas disponibles" description="Las rutas habilitadas para tu cuenta aparecerán aquí." />}
      <AppButton secondary title="Actualizar jornada" onPress={() => void load()} />
      <CollectionMap points={Array.isArray(selected?.puntos) ? selected.puntos : []} markers={position ? [{ id: 'me', title: 'Tu posición GPS', coordinate: position }] : []} />
      <AppButton secondary title={tracking ? 'Desactivar GPS' : '⌖  Activar mi ubicación GPS'} onPress={() => setTracking(!tracking)} />
      {tracking && <Text type="small" themeColor="textSecondary">{position ? 'GPS activo en esta pantalla. La ubicación no se está enviando al servidor.' : 'Buscando tu ubicación…'}</Text>}
      {selected && <Card><Text type="subtitle">{selected.nombre || 'Control de ruta'}</Text><Badge>{routeStatus(selected.estado)}</Badge>
        <AppButton title="Iniciar recorrido" disabled={busy || selected.estado === 'en_curso' || selected.estado === 'completada'} loading={busy} onPress={() => void update('en_curso')} />
        <AppButton secondary title="Marcar como completada" disabled={busy || selected.estado !== 'en_curso'} onPress={() => void update('completada')} />
      </Card>}
      <SectionTitle>Puntos de atención · {reports.length}</SectionTitle>
      {reports.length ? reports.map((p) => <Card key={p.id}><Badge tone="amber">Pendiente</Badge><Text type="smallBold">{p.descripcion}</Text></Card>) : <Text type="small" themeColor="textSecondary">No hay reportes pendientes disponibles.</Text>}
      <View><AppButton secondary title="Abrir registro de campo  →" onPress={() => router.push('/field-registro')} /></View>
    </>}
  </AppScreen>;
}

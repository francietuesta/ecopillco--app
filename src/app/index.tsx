import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, CitizenNav, Notice, SectionTitle } from '@/components/ui/app-ui';
import { CollectionMap } from '@/components/collection-map';
import { SessionAction } from '@/components/session-action';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { type Route, routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';

async function fetchRoutes(): Promise<Route[]> {
  const { data, error } = await supabase.from('rutas').select('*');
  if (error) throw error;
  return data || [];
}

const shortcuts: { title: string; detail: string; icon: string; href: Href }[] = [
  { title: 'Horarios', detail: 'Planifica tu día', icon: '◷', href: '/schedule' },
  { title: 'Reportar', detail: 'Cuidemos tu zona', icon: '⚑', href: '/citizen-map' },
  { title: 'Obras', detail: 'Tu distrito avanza', icon: '▦', href: '/works' },
  { title: 'Calificar', detail: 'Tu opinión cuenta', icon: '☆', href: '/rating' },
];
export default function EntryScreen() {
  const { profile } = useSession();
  if (!profile) return <Redirect href="/login" />;
  if (profile.role === 'conductor') return <Redirect href="/collector-route" />;
  if (profile.role === 'administrativo') return <Redirect href="/admin-dashboard" />;
  return <HomeScreen />;
}

function HomeScreen() {
  const { profile } = useSession();
  const { data: routes, loading, error, refresh: load } = useRemoteData(fetchRoutes, []);
  const active = routes.find((r) => r.estado === 'en_curso');
  return <AppScreen title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" back={false} action={<SessionAction />} footer={<CitizenNav active="Inicio" />}>
    <View style={{ gap: 6 }}><Text themeColor="textSecondary" type="small">Hola, {profile?.name.split(' ')[0]} 👋</Text>
      <Text type="title">Tu ciudad limpia,{ '\n' }tu día más simple.</Text>
    </View>
    <CollectionMap points={Array.isArray(active?.puntos) ? active.puntos : []} />
    <Card>
      <Badge tone={active ? 'green' : 'gray'}>{active ? '● Recolección en curso' : 'Servicio de recolección'}</Badge>
      {loading ? <ActivityIndicator color={UI.primary} /> : error ? <><Notice error>No pudimos cargar las rutas. Inténtalo nuevamente.</Notice><AppButton title="Volver a cargar" secondary onPress={load} /></> : <>
        <Text type="subtitle">{active?.nombre || 'Organiza tu próxima recolección'}</Text>
        <Text type="small" themeColor="textSecondary">{active ? `Estado: ${routeStatus(active.estado)}. Consulta los horarios de tu zona. La ubicación del camión no está disponible en tiempo real.` : 'Consulta los días de recojo y prepara tus residuos separados.'}</Text>
        <AppButton title="Consultar horarios  →" onPress={() => router.push('/schedule')} />
      </>}
    </Card>
    <SectionTitle>¿Qué necesitas hoy?</SectionTitle>
    <View style={styles.grid}>{shortcuts.map((item) => <Pressable key={item.title} accessibilityRole="button" onPress={() => router.push(item.href)} style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.7 }]}>
      <View style={styles.icon}><Text style={{ fontSize: 25, color: UI.primary }}>{item.icon}</Text></View><Text type="smallBold">{item.title}</Text><Text type="small" style={{ color: UI.muted, fontSize: 12 }}>{item.detail}</Text>
    </Pressable>)}</View>
    <Card style={{ backgroundColor: UI.tint }}><Text type="subtitle">Reciclar también tiene beneficios.</Text><Text themeColor="textSecondary" type="small">Descubre las iniciativas y comercios de tu comunidad.</Text><AppButton secondary title="Explorar beneficios  →" onPress={() => router.push('/promotions')} /></Card>
  </AppScreen>;
}
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  shortcut: { flexGrow: 1, flexBasis: '44%', backgroundColor: UI.surface, padding: 16, borderRadius: 20, gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
});

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, CitizenNav, SectionTitle } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { SessionAction } from '@/components/session-action';
import { useSession } from '@/lib/session';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES, stopArrival, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';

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
  const { fleet, resetDemo } = useSimulation();
  const [routeId, setRouteId] = useState(DEMO_ROUTES[0].id);
  const route = DEMO_ROUTES.find((r) => r.id === routeId)!;
  const truck = fleet.find((v) => v.routeId === routeId)!;
  const arrival = stopArrival(truck);
  const position = vehiclePosition(truck);
  return <AppScreen title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" back={false} action={<SessionAction />} footer={<CitizenNav active="Inicio" />}>
    <View style={{ gap: 6 }}><Text themeColor="textSecondary" type="small">Hola, {profile?.name.split(' ')[0]} 👋</Text>
      <Text type="title">Tu ciudad limpia,{ '\n' }tu día más simple.</Text>
    </View>
    <Chips values={DEMO_ROUTES.map((r) => r.name)} value={route.name} onChange={(value) => setRouteId(DEMO_ROUTES.find((r) => r.name === value)!.id)} />
    <FleetMap routeId={routeId} />
    <Card>
      <Badge>{route.truck} · {routeStatus(truck.status)} · Simulado</Badge>
      <Text type="subtitle">{truck.status === 'completada' ? 'Recorrido de prueba finalizado' : arrival.passed ? 'El camión ya pasó por la parada' : vehicleOutside(truck) ? 'Camión fuera del sector' : `Camión acercándose · ${arrival.minutes} min aprox.`}</Text>
      <Text type="small" themeColor="textSecondary">{route.sector}. Horario simulado: {route.schedule}.</Text>
      <Text type="small" themeColor="textSecondary">{arrival.meters} m hasta la parada de referencia de la ruta. Tiempo estimado de prueba, no de tu domicilio.</Text>
      <Text type="small" themeColor="textSecondary">GPS simulado: {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
      <AppButton title="⚑  Reportar un punto crítico" onPress={() => router.push('/citizen-map')} />
      {truck.status === 'completada' && <AppButton title="Reiniciar simulación" secondary onPress={resetDemo} />}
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
  shortcut: { flexGrow: 1, flexBasis: '44%', backgroundColor: UI.surface, padding: 16, borderRadius: 16, gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
});

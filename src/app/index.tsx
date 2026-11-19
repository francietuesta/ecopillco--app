import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { ActionTile, AppButton, AppScreen, Badge, Card, Chips, CitizenNav, HeroCard, SectionTitle } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { SessionAction } from '@/components/session-action';
import { useSession } from '@/lib/session';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES, stopArrival, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';
import { BenefitBanner } from '@/components/ui/BenefitBanner';
import { PromoCarousel } from '@/components/ui/PromoCarousel';

const shortcuts: { title: string; detail: string; icon: string; href: Href }[] = [
  { title: 'Horarios', detail: 'Planifica tu día', icon: '🗓️', href: '/schedule' },
  { title: 'Reportar', detail: 'Cuidemos tu zona', icon: '📍', href: '/citizen-map' },
  { title: 'Obras', detail: 'Tu distrito avanza', icon: '🏗️', href: '/works' },
  { title: 'Calificar', detail: 'Tu opinión cuenta', icon: '⭐', href: '/rating' },
];

const promoBanners = [
  {
    id: 1,
    title: 'Liquidación fin de año',
    image: require('../../assets/images/liquidacion.png'),
    href: '/promotions',
  },
  {
    id: 2,
    title: 'Club B – Gana puntos sin gastar dinero',
    image: require('../../assets/images/clubb.png'),
    href: '/club-b',
  },
  {
    id: 3,
    title: '10 % OFF en productos ecológicos',
    image: require('../../assets/images/offer-eco.png'),
    href: '/promotions',
  },
];

export default function EntryScreen() {
  const { profile } = useSession();
  const dims = useWindowDimensions();
  const isDesktop = dims.width >= 1024;
  if (!profile) {
    if (isDesktop) return <Redirect href="/admin-dashboard" />;
    return <Redirect href="/login" />;
  }
  // En escritorio, todos los roles van directo al dashboard
  if (isDesktop) return <Redirect href="/admin-dashboard" />;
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
  const outside = vehicleOutside(truck);
  const online = truck.status === 'en_curso' && !outside;
  const { title: stateTitle, detail: stateDetail } = truck.status === 'completada'
    ? { title: 'Recorrido de prueba finalizado', detail: 'Puedes reiniciar la simulación para volver a seguir el camión.' }
    : arrival.passed
      ? { title: 'El camión ya pasó por la parada', detail: 'La próxima visita depende del cronograma de tu zona.' }
      : outside
        ? { title: 'Camión fuera del sector', detail: 'La unidad se alejó de la geocerca asignada en esta simulación.' }
        : { title: `Camión acercándose · ${arrival.minutes} min aprox.`, detail: `Ya está a ${arrival.meters} m de la parada de referencia de la ruta.` };

  return <AppScreen title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" back={false}
    action={<SessionAction />} footer={<CitizenNav active="Inicio" />}
    headerExtra={<View style={styles.headerExtra}>
      <View style={{ gap: 6 }}>
        <Text style={styles.greeting}>Hola, {profile?.name.split(' ')[0]} 👋</Text>
        <Text style={styles.heroTitle}>Tu ciudad limpia,{'\n'}tu día más simple.</Text>
      </View>
      <View style={styles.liveCard}>
        <View style={styles.liveRow}>
          <View style={styles.liveIcon}><Text style={styles.liveEmoji}>🚛</Text></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold" numberOfLines={1}>{route.name}</Text>
            <Text style={styles.liveMeta} numberOfLines={1}>{route.truck} · {route.schedule}</Text>
          </View>
          <Badge dot tone={online ? 'green' : outside ? 'amber' : 'gray'}>
            {online ? 'En línea' : outside ? 'Fuera de ruta' : routeStatus(truck.status)}
          </Badge>
        </View>
        <View style={styles.liveStats}>
          <View style={{ flex: 1 }}>
            <Text style={styles.liveValue}>{arrival.passed ? '—' : `≈ ${arrival.minutes} min`}</Text>
            <Text style={styles.liveLabel}>Llegada estimada</Text>
          </View>
          <View style={styles.liveDivider} />
          <View style={{ flex: 1 }}>
            <Text style={styles.liveValue}>{arrival.meters} m</Text>
            <Text style={styles.liveLabel}>Distancia a la parada</Text>
          </View>
        </View>
      </View>
    </View>}>
    <BenefitBanner
      title="Beneficio del día"
      subtitle="10 % OFF en productos reciclables"
      image={require('../../assets/images/beneficio-dia.png')}
      onPress={() => router.push('/promotions')}
    />
    <PromoCarousel items={promoBanners} />
    <SectionTitle action={<Badge tone="gray" dot>Simulado</Badge>}>Tu camión en el mapa</SectionTitle>
    <Chips values={DEMO_ROUTES.map((r) => r.name)} value={route.name}
      onChange={(value) => setRouteId(DEMO_ROUTES.find((r) => r.name === value)!.id)} />
    <FleetMap routeId={routeId} />

    <Card>
      <View style={styles.stateRow}>
        <Badge tone={online ? 'green' : outside ? 'amber' : 'gray'} dot>{routeStatus(truck.status)}</Badge>
        <Text type="small" style={styles.stateMeta}>{route.truck}</Text>
      </View>
      <Text type="subtitle">{stateTitle}</Text>
      <Text type="small" themeColor="textSecondary">{stateDetail}</Text>
      <View style={styles.detailBox}>
        <View style={styles.detailItem}>
          <Text style={styles.detailIcon}>🕒</Text>
          <View style={{ flex: 1 }}>
            <Text type="smallBold">{route.schedule}</Text>
            <Text type="small" themeColor="textSecondary">{route.days}</Text>
          </View>
        </View>
        <View style={styles.detailItem}>
          <Text style={styles.detailIcon}>📡</Text>
          <View style={{ flex: 1 }}>
            <Text type="smallBold">GPS simulado</Text>
            <Text type="small" themeColor="textSecondary">{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
          </View>
        </View>
      </View>
      <AppButton icon="📍" title="Reportar un punto crítico" onPress={() => router.push('/citizen-map')} />
      {truck.status === 'completada' && <AppButton title="Reiniciar simulación" variant="secondary" onPress={resetDemo} />}
    </Card>

    <SectionTitle>¿Qué necesitas hoy?</SectionTitle>
    <View style={styles.grid}>
      {shortcuts.map((item) => <ActionTile key={item.title} icon={item.icon} title={item.title}
        detail={item.detail} onPress={() => router.push(item.href)} />)}
    </View>

    <HeroCard>
      <View style={styles.benefitRow}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.benefitTag}>BENEFICIOS VERDES</Text>
          <Text style={styles.benefitTitle}>Reciclar también{'\n'}tiene recompensas.</Text>
          <Text style={styles.benefitText}>Descubre comercios e iniciativas que apoyan el reciclaje en tu comunidad.</Text>
        </View>
        <Text style={styles.benefitEmoji}>🎁</Text>
      </View>
      <AppButton variant="outline" title="Explorar beneficios  →" onPress={() => router.push('/promotions')} />
    </HeroCard>
  </AppScreen>;
}

const styles = StyleSheet.create({
  headerExtra: { gap: 16 },
  greeting: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5, lineHeight: 19, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 28, lineHeight: 35, fontWeight: '800', letterSpacing: -0.8 },

  liveCard: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 16, gap: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  liveIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  liveEmoji: { fontSize: 25, lineHeight: 31 },
  liveMeta: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '600', marginTop: 1 },
  liveStats: { flexDirection: 'row', alignItems: 'center', backgroundColor: UI.input, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 6 },
  liveValue: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: UI.ink, letterSpacing: -0.5, textAlign: 'center' },
  liveLabel: { fontSize: 11, lineHeight: 16, color: UI.muted, textAlign: 'center', fontWeight: '600' },
  liveDivider: { width: 1, height: 32, backgroundColor: UI.border },
  liveHint: { fontSize: 11.5, lineHeight: 16, color: UI.muted, fontWeight: '600' },

  stateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stateMeta: { color: UI.muted, fontWeight: '700' },
  detailBox: { gap: 10, backgroundColor: UI.input, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailIcon: { fontSize: 17, lineHeight: 22 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitTag: { color: 'rgba(255,255,255,0.8)', fontSize: 10.5, lineHeight: 15, fontWeight: '800', letterSpacing: 1.2 },
  benefitTitle: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  benefitText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  benefitEmoji: { fontSize: 46, lineHeight: 56 },
});
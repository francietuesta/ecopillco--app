import { type ComponentProps, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Redirect, router, useFocusEffect, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { ActionTile, AppButton, AppScreen, Badge, Card, Chips, CitizenNav, HeroCard, SectionTitle } from '@/components/ui/app-ui';
import { CampaignPopup } from '@/components/ui/campaign-popup';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { CitizenBalanceCard, CitizenPointsPill } from '@/components/citizen-balance-card';
import { CitizenMenu } from '@/components/ui/citizen-menu';
import { FleetMap } from '@/components/fleet-map';
import { useSession, type Profile } from '@/lib/session';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES, arrivalTo, stopArrival, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { homeCoordinate, homeRoute, loadHomeAddress, type HomeAddress } from '@/lib/home-address';
import { useSimulation } from '@/lib/simulation';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useNotifications } from '@/lib/notifications';
import { cachedCitizenTourSeen, hasSeenCitizenTour } from '@/lib/citizen-tour';
import { cachedDataPolicyAccepted, hasAcceptedDataPolicy } from '@/lib/data-policy';
import { goToLogin } from '@/lib/auth-gate';

/** Estado real de la flota para una ruta, cuando ya hay GPS real. */
function useRealRouteState(routeId: string) {
  const { positions } = useLiveFleet();
  const hasRealFleet = Object.keys(positions).length > 0;
  const live = positions[routeId];
  const liveFresh = !!live && isLivePositionFresh(live);
  const noSignal = hasRealFleet && !liveFresh;
  return { hasRealFleet, live, liveFresh, noSignal };
}

function fallbackVehicle(routeId: string) {
  return { routeId, meters: 0, status: 'pendiente' as const, deviating: false };
}

const shortcuts: { title: string; detail: string; icon: string; href: Href }[] = [
  { title: 'Cronograma', detail: 'Días y horas por zona', icon: '🗓️', href: '/schedule' },
  { title: 'Avisos de recolección', detail: 'Sobre el servicio de recolección', icon: '🔔', href: '/notifications' },
  { title: 'Ayuda', detail: 'Guías paso a paso', icon: '💡', href: '/help-tutorials' },
  { title: 'Reportar', detail: 'Cuidemos tu zona', icon: '📍', href: '/alert-residuos' },
  { title: 'Obras', detail: 'Tu distrito avanza', icon: '🏗️', href: '/works' },
  { title: 'Calificar', detail: 'Tu opinión cuenta', icon: '⭐', href: '/rating' },
];

/**
 * Mapa de la flota que se monta un instante después del arranque. El WebView del
 * mapa (Leaflet/Chromium) es la carga más pesada de la pantalla de inicio: si se
 * monta de inmediato compite con el primer toque y hace que los botones se
 * sientan lentos al abrir la app. Mostramos un recuadro "Cargando mapa…" y lo
 * reemplazamos por el mapa en cuanto la pantalla ya está lista.
 */
function DeferredFleetMap(props: ComponentProps<typeof FleetMap>) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1400);
    return () => clearTimeout(timer);
  }, []);
  if (!ready) {
    return <View style={styles.mapPlaceholder}>
      <Text type="small">🗺️  Cargando mapa…</Text>
    </View>;
  }
  return <FleetMap {...props} />;
}

export default function EntryScreen() {
  const { profile } = useSession();
  const dims = useWindowDimensions();
  const isDesktop = dims.width >= 1024;
  // En escritorio: panel para administrativos y vista móvil para conductores.
  if (isDesktop) {
    if (!profile) return <Redirect href="/login" />;
    if (profile.role === 'administrativo' || profile.role === 'supervisor') return <Redirect href="/admin-dashboard" />;
    if (profile.role === 'conductor') return <Redirect href="/collector-route" />;
    return <Redirect href="/login" />;
  }
  // En el celular el ciudadano entra directo, incluso sin cuenta (modo invitado).
  if (profile?.role === 'conductor') return <Redirect href="/collector-route" />;
  if (profile?.role === 'administrativo' || profile?.role === 'supervisor') return <Redirect href="/admin-dashboard" />;
  return <CitizenHome />;
}

/**
 * Puerta del inicio ciudadano: la primera vez que la cuenta entra debe aceptar
 * la política de tratamiento de datos; luego se muestra la guía de bienvenida.
 * Ambas decisiones se recuerdan en el dispositivo.
 */
function CitizenHome() {
  const { profile } = useSession();
  const isGuest = !profile;
  const [policyAccepted, setPolicyAccepted] = useState<boolean | null>(() => (
    isGuest ? true : cachedDataPolicyAccepted(profile?.id)
  ));
  const [tourSeen, setTourSeen] = useState<boolean | null>(() => (isGuest ? true : cachedCitizenTourSeen(profile?.id)));

  useEffect(() => {
    if (isGuest || !profile?.id || policyAccepted !== null) return;
    let active = true;
    void hasAcceptedDataPolicy(profile.id).then((accepted) => { if (active) setPolicyAccepted(accepted); });
    return () => { active = false; };
  }, [isGuest, profile?.id, policyAccepted]);

  useEffect(() => {
    if (isGuest || !profile?.id || !policyAccepted || tourSeen !== null) return;
    let active = true;
    void hasSeenCitizenTour(profile.id).then((seen) => { if (active) setTourSeen(seen); });
    return () => { active = false; };
  }, [isGuest, profile?.id, policyAccepted, tourSeen]);

  if (!isGuest && policyAccepted === null) return <View style={styles.tourGate}>
    <ActivityIndicator color={UI.primary} accessibilityLabel="Preparando tu ingreso" />
  </View>;
  // La ruta es nueva: se castea para no depender de los tipos generados por el servidor de desarrollo.
  if (!isGuest && !policyAccepted) return <Redirect href={'/data-policy' as Href} />;
  if (!isGuest && tourSeen === null) return <View style={styles.tourGate}>
    <ActivityIndicator color={UI.primary} accessibilityLabel="Preparando la guía de bienvenida" />
  </View>;
  if (!isGuest && !tourSeen) return <Redirect href="/citizen-tour" />;
  return <HomeScreen />;
}

function HomeScreen() {
  const { profile } = useSession();
  const isGuest = !profile;
  const requireAccount = (action: () => void, mode: 'login' | 'register' = 'register') => {
    if (isGuest) { goToLogin(mode); return; }
    action();
  };
  const { notifications, unreadCount } = useNotifications('ciudadano');
  const { routes: appRoutes } = useAppRoutes();
  const [routeId, setRouteId] = useState(DEMO_ROUTES[0].id);
  const [routeService, setRouteService] = useState<'segregacion' | 'general'>('segregacion');
  const [home, setHome] = useState<HomeAddress | null>(null);
  const showingGeneral = routeService === 'general';
  const serviceRoutes = appRoutes.filter((item) => item.service === routeService);

  // La dirección puede cambiar en "Mi domicilio"; se relee al volver.
  const appliedHomeRoute = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!profile?.id) return;
    let active = true;
    void loadHomeAddress(profile.id).then((value) => {
      if (!active) return;
      setHome(value);
      // La primera vez mostramos el camión que sí cubre el punto guardado.
      if (value && !appliedHomeRoute.current) {
        appliedHomeRoute.current = true;
        setRouteId(homeRoute(value).id);
      }
    });
    return () => { active = false; };
  }, [profile]));

  return <AppScreen title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" back={false}
    action={<CitizenMenu active="Inicio" />} footer={<CitizenNav active="Inicio" />}
    headerExtra={<HomeHeaderExtra profile={profile} routeId={routeId} showingGeneral={showingGeneral} home={home} />}>

    {isGuest ? <Pressable accessibilityRole="button" accessibilityLabel="Crear cuenta o iniciar sesión"
      onPress={() => goToLogin('register')}
      style={({ pressed }) => [styles.guestBanner, pressed && styles.pressed]}>
      <Text style={styles.guestBannerEmoji}>👋</Text>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold">Estás explorando como invitado</Text>
        <Text type="small" themeColor="textSecondary">
          Toca aquí o en cualquier opción para crear tu cuenta o iniciar sesión.
        </Text>
      </View>
      <Text style={styles.guestBannerArrow}>›</Text>
    </Pressable> : null}

    <View style={styles.serviceTabs}>
      <Chips
        values={['Segregación', 'Camión recolector']}
        value={showingGeneral ? 'Camión recolector' : 'Segregación'}
        onChange={(value) => requireAccount(() => {
          const next = value === 'Camión recolector' ? 'general' : 'segregacion';
          setRouteService(next);
          if (next === 'segregacion' && !appRoutes.some((item) => item.id === routeId && item.service === 'segregacion')) {
            setRouteId(appRoutes.find((item) => item.service === 'segregacion')?.id ?? appRoutes[0].id);
          }
        })}
      />
    </View>

    {showingGeneral ? <>
      <Card style={styles.emptyService}>
        <View style={styles.emptyServiceIcon}><Text style={styles.emptyServiceEmoji}>🚛</Text></View>
        <Text type="subtitle">Rutas del camión recolector</Text>
        <Text type="small" themeColor="textSecondary">
          La municipalidad aún no ha registrado rutas de recolección general. Cuando las agregue,
          aparecerán en este espacio con sus horarios y su recorrido.
        </Text>
      </Card>
      <DeferredFleetMap service="general" showSegregationHouses={false} />
    </> : <>
      <DeferredFleetMap routeId={routeId} showSegregationHouses={false} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routeChips}>
        {serviceRoutes.map((item) => {
          const selected = item.id === routeId;
          return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }}
            onPress={() => requireAccount(() => setRouteId(item.id))}
            style={({ pressed }) => [styles.routeChip, selected && styles.routeChipActive, pressed && styles.pressed]}>
            <Text type="smallBold" style={{ color: selected ? '#FFFFFF' : UI.muted, fontSize: 12.5 }}>{item.name}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <AppButton icon="🗺️" title="Ver mapa en pantalla completa"
        onPress={() => requireAccount(() => router.push({ pathname: '/citizen-live-map', params: { routeId } }))} />
    </>}

    <NoticeBanner location="inicio" />

    <SectionTitle action={home ? <Badge tone="green" dot>Definida</Badge> : <Badge tone="amber">Pendiente</Badge>}>Mi punto de recolección</SectionTitle>
    <HomePickupCard home={home} isGuest={isGuest} />

    <SectionTitle>Tu saldo ecológico</SectionTitle>
    <CitizenBalanceCard userId={profile?.id} userEmail={profile?.email}
      guest={isGuest} onRequireAccount={() => goToLogin('register')} />

    <HomeTruckStateCard routeId={routeId} home={home} isGuest={isGuest} />

    <Pressable accessibilityRole="button" accessibilityLabel="Abrir notificaciones"
      onPress={() => requireAccount(() => router.push('/notifications'))}
      style={({ pressed }) => [styles.noticesCard, pressed && { opacity: 0.9 }]}>
      <View style={styles.noticesIcon}><Text style={styles.noticesEmoji}>🔔</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">{unreadCount ? `Tienes ${unreadCount} aviso${unreadCount === 1 ? '' : 's'} sin leer` : 'Avisos del servicio de recolección'}</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>
          {notifications[0]?.titulo || 'Horarios, alertas y campañas del distrito.'}
        </Text>
      </View>
      {unreadCount ? <Badge tone="amber" dot>{unreadCount}</Badge> : <Text style={styles.noticesArrow}>›</Text>}
    </Pressable>

    <Pressable accessibilityRole="button" accessibilityLabel="Abrir tutoriales de convivencia"
      onPress={() => requireAccount(() => router.push('/tutorials'))}
      style={({ pressed }) => [styles.tutorialsCard, pressed && { opacity: 0.9 }]}>
      <View style={styles.tutorialsIcon}><Text style={styles.tutorialsEmoji}>📚</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">Aprende a cuidar tu barrio</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>
          Tutoriales cortos de reciclaje y convivencia.
        </Text>
      </View>
      <Text style={styles.noticesArrow}>›</Text>
    </Pressable>

    <SectionTitle>¿Qué necesitas hoy?</SectionTitle>
    <View style={styles.grid}>
      {shortcuts.map((item) => <ActionTile key={item.title} icon={item.icon} title={item.title}
        detail={item.detail} onPress={() => requireAccount(() => router.push(item.href))} />)}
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
      <AppButton variant="outline" title="Explorar beneficios  →"
        onPress={() => requireAccount(() => router.push('/promotions'))} />
    </HeroCard>
    {profile ? <CampaignPopup userId={profile.id} /> : null}
  </AppScreen>;
}

/**
 * Cabecera reactiva: solo esta parte se vuelve a pintar con el movimiento del
 * camión, sin re-renderizar toda la pantalla de inicio cada segundo.
 */
function HomeHeaderExtra({ profile, routeId, showingGeneral, home }: {
  profile: Profile | null;
  routeId: string;
  showingGeneral: boolean;
  home: HomeAddress | null;
}) {
  const { fleet } = useSimulation();
  const { routes: appRoutes } = useAppRoutes();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const isGuest = !profile;
  const route = appRoutes.find((r) => r.id === routeId) ?? appRoutes[0];
  const truck = fleet.find((v) => v.routeId === routeId) ?? fallbackVehicle(routeId);
  const { hasRealFleet, liveFresh, noSignal } = useRealRouteState(routeId);
  const homeInfo = home ? homeRoute(home) : null;
  const arrival = home && homeInfo?.id === routeId ? arrivalTo(truck, homeCoordinate(home)) : stopArrival(truck);
  const outside = vehicleOutside(truck);
  const online = noSignal ? false : liveFresh ? true : truck.status === 'en_curso' && !outside;
  const statusText = noSignal ? 'Sin señal' : liveFresh ? 'En vivo' : online ? 'En línea' : outside ? 'Fuera de ruta' : routeStatus(truck.status);
  const etaText = hasRealFleet ? '' : arrival.passed ? 'Ya pasó' : `≈ ${arrival.minutes} min`;
  const toggleSummary = () => {
    if (isGuest) { goToLogin('register'); return; }
    setSummaryOpen((current) => !current);
  };
  return <View style={styles.compactHeader}>
    <View style={styles.headerTopRow}>
      <Text style={styles.greeting} numberOfLines={1}>
        Hola, {profile ? profile.name.split(' ')[0] : 'vecino'} 👋
      </Text>
      {isGuest
        ? <Pressable accessibilityRole="button" accessibilityLabel="Iniciar sesión o crear cuenta"
          onPress={() => goToLogin('login')}
          style={({ pressed }) => [styles.enterButton, pressed && styles.pressed]}>
          <Text style={styles.enterButtonText}>Entrar</Text>
        </Pressable>
        : <CitizenPointsPill userId={profile?.id} userEmail={profile?.email} />}
    </View>
    {showingGeneral ? <View style={styles.summaryPill}>
      <View style={[styles.summaryDot, { backgroundColor: 'rgba(255,255,255,0.55)' }]} />
      <Text style={styles.summaryText} numberOfLines={1}>
        Camión recolector · Aún no hay rutas registradas
      </Text>
    </View> : <Pressable accessibilityRole="button"
      accessibilityLabel={summaryOpen ? 'Ocultar resumen del camión' : 'Mostrar resumen del camión'}
      accessibilityState={{ expanded: summaryOpen }}
      onPress={toggleSummary}
      style={({ pressed }) => [styles.summaryPill, pressed && styles.pressed]}>
      <View style={[styles.summaryDot, {
        backgroundColor: noSignal ? 'rgba(255,255,255,0.55)' : liveFresh || online ? '#7EE3A6' : outside ? '#FFC46B' : 'rgba(255,255,255,0.55)',
      }]} />
      <Text style={styles.summaryText} numberOfLines={1}>
        {route.name} · {statusText}{etaText ? ` · ${etaText}` : ''}
      </Text>
      <Text style={styles.summaryChevron}>{summaryOpen ? '⌃' : '⌄'}</Text>
    </Pressable>}

    {!showingGeneral && summaryOpen ? <View style={styles.liveCard}>
      <View style={styles.liveRow}>
        <View style={styles.liveIcon}><Text style={styles.liveEmoji}>🚛</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text type="smallBold" numberOfLines={1}>{route.name}</Text>
          <Text style={styles.liveMeta} numberOfLines={1}>{route.truck} · {route.schedule}</Text>
        </View>
        <Badge dot tone={noSignal ? 'gray' : liveFresh || online ? 'green' : outside ? 'amber' : 'gray'}>
          {statusText}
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
          <Text style={styles.liveLabel}>{home && homeInfo?.id === routeId ? 'Distancia a tu punto' : 'Distancia a la parada'}</Text>
        </View>
      </View>
      <Text style={styles.liveHint}>{route.sector}</Text>
    </View> : null}
  </View>;
}

function HomePickupCard({ home, isGuest }: { home: HomeAddress | null; isGuest: boolean }) {
  const { fleet } = useSimulation();
  const homeInfo = home ? homeRoute(home) : null;
  const homeTruck = homeInfo ? fleet.find((v) => v.routeId === homeInfo.id) : null;
  const homeArrival = home && homeTruck ? arrivalTo(homeTruck, homeCoordinate(home)) : null;
  const { liveFresh, noSignal } = useRealRouteState(homeInfo?.id ?? '');
  const requireAccount = (action: () => void) => {
    if (isGuest) { goToLogin('register'); return; }
    action();
  };
  return <Card>
    {home && homeInfo && homeArrival ? <>
      <View style={styles.homeRow}>
        <View style={styles.homeIcon}><Text style={styles.homeEmoji}>📍</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="smallBold">{home.label}</Text>
          <Text type="small" themeColor="textSecondary">{home.latitude.toFixed(5)}, {home.longitude.toFixed(5)}</Text>
        </View>
      </View>
      <View style={styles.pickupBox}>
        <Text style={styles.pickupTag}>TU CAMIÓN DE RECOLECCIÓN</Text>
        <Text type="smallBold">{homeInfo.name} · {homeInfo.truck}</Text>
        <Text type="small" themeColor="textSecondary">{homeInfo.schedule} · {homeInfo.days}</Text>
      </View>
      <View style={styles.etaRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.etaValue}>{noSignal ? 'Sin señal' : liveFresh ? 'En vivo' : homeArrival.passed ? 'Ya pasó' : `≈ ${homeArrival.minutes} min`}</Text>
          <Text style={styles.etaLabel}>
            {noSignal ? 'Aún no hay posición GPS para esta ruta' : liveFresh ? 'El camión reporta su ubicación en tiempo real' : homeArrival.passed ? 'La próxima visita depende del cronograma' : `${homeArrival.meters} m para llegar a tu punto`}
          </Text>
        </View>
        <Badge tone={noSignal ? 'gray' : liveFresh || !homeArrival.passed ? 'green' : 'gray'} dot>{noSignal ? 'Sin señal' : liveFresh ? 'En vivo' : homeArrival.passed ? 'Pasó' : 'En camino'}</Badge>
      </View>
      <AppButton icon="✏️" title="Cambiar mi ubicación" variant="secondary"
        onPress={() => requireAccount(() => router.push('/citizen-map'))} />
      <AppButton icon="🗺️" title="Ver mi punto en el mapa"
        onPress={() => requireAccount(() => router.push({ pathname: '/citizen-live-map', params: { routeId: homeInfo.id } }))} />
    </> : <>
      <View style={styles.intro}>
        <View style={styles.introIcon}><Text style={styles.introEmoji}>📍</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text type="subtitle">¿Dónde recogemos tus residuos?</Text>
          <Text type="small" themeColor="textSecondary">Marca tu casa o el punto de recojo y te avisaremos qué camión llega y a qué hora.</Text>
        </View>
      </View>
      <AppButton icon="📍" title="Definir mi ubicación"
        onPress={() => requireAccount(() => router.push('/citizen-map'))} />
    </>}
  </Card>;
}

function HomeTruckStateCard({ routeId, home, isGuest }: {
  routeId: string;
  home: HomeAddress | null;
  isGuest: boolean;
}) {
  const { fleet, resetDemo } = useSimulation();
  const { routes: appRoutes } = useAppRoutes();
  const route = appRoutes.find((r) => r.id === routeId) ?? appRoutes[0];
  const truck = fleet.find((v) => v.routeId === routeId) ?? fallbackVehicle(routeId);
  const { hasRealFleet, live, liveFresh, noSignal } = useRealRouteState(routeId);
  const homeInfo = home ? homeRoute(home) : null;
  const arrival = home && homeInfo?.id === routeId ? arrivalTo(truck, homeCoordinate(home)) : stopArrival(truck);
  const position = live ? { latitude: live.latitude, longitude: live.longitude } : vehiclePosition(truck);
  const outside = live ? live.outside : vehicleOutside(truck);
  const online = noSignal ? false : liveFresh ? true : truck.status === 'en_curso' && !outside;
  const arrivalTarget = home && homeInfo?.id === routeId ? 'tu punto' : 'la parada';
  const { title: stateTitle, detail: stateDetail } = noSignal
    ? { title: 'Sin señal del camión', detail: 'Aún no hay posición GPS para esta ruta. Se activará cuando el camión envíe su ubicación.' }
    : liveFresh
      ? { title: 'Camión en vivo', detail: 'Ubicación actualizada por GPS en tiempo real.' }
      : truck.status === 'completada'
        ? { title: 'Recorrido de prueba finalizado', detail: 'Puedes reiniciar la simulación para volver a seguir el camión.' }
        : arrival.passed
          ? { title: `El camión ya pasó por ${arrivalTarget}`, detail: 'La próxima visita depende del cronograma de tu zona.' }
          : outside
            ? { title: 'Camión fuera del sector', detail: 'La unidad se alejó de la geocerca asignada en esta simulación.' }
            : { title: `Camión acercándose · ${arrival.minutes} min aprox.`, detail: `Ya está a ${arrival.meters} m de ${arrivalTarget === 'tu punto' ? 'tu punto de recolección' : 'la parada de referencia de la ruta'}.` };
  const requireAccount = (action: () => void) => {
    if (isGuest) { goToLogin('register'); return; }
    action();
  };
  return <Card>
    <View style={styles.stateRow}>
      <Badge tone={noSignal ? 'gray' : liveFresh || online ? 'green' : outside ? 'amber' : 'gray'} dot>{noSignal ? 'Sin señal' : liveFresh ? 'En vivo' : routeStatus(truck.status)}</Badge>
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
          <Text type="smallBold">Ubicación del camión</Text>
          <Text type="small" themeColor="textSecondary">{noSignal ? 'Sin señal' : `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`}</Text>
        </View>
      </View>
    </View>
    <AppButton icon="📍" title="Reportar un punto crítico"
      onPress={() => requireAccount(() => router.push('/alert-residuos'))} />
    {!hasRealFleet && truck.status === 'completada' && <AppButton title="Reiniciar simulación" variant="secondary"
      onPress={() => requireAccount(resetDemo)} />}
  </Card>;
}

const styles = StyleSheet.create({
  tourGate: { flex: 1, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center' },
  compactHeader: { gap: 8 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  greeting: { flex: 1, minWidth: 0, color: 'rgba(255,255,255,0.9)', fontSize: 13.5, lineHeight: 19, fontWeight: '700' },
  summaryPill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)', borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 9,
  },
  summaryDot: { width: 7, height: 7, borderRadius: 4 },
  summaryText: { flex: 1, minWidth: 0, color: '#FFFFFF', fontSize: 12.5, lineHeight: 17, fontWeight: '700' },
  summaryChevron: { color: 'rgba(255,255,255,0.9)', fontSize: 13, lineHeight: 17, fontWeight: '800' },
  pressed: { opacity: 0.85 },

  enterButton: {
    backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.38)',
    borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7,
  },
  enterButtonText: { color: '#FFFFFF', fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  guestBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.tint,
    borderWidth: 1, borderColor: UI.tintStrong, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12,
  },
  guestBannerEmoji: { fontSize: 20, lineHeight: 26 },
  guestBannerArrow: { fontSize: 22, lineHeight: 26, color: UI.primary, fontWeight: '800' },

  serviceTabs: { marginBottom: 4 },
  mapPlaceholder: {
    height: 340, borderRadius: 20, backgroundColor: UI.input,
    borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center',
  },
  emptyService: { gap: 8, alignItems: 'flex-start' },
  emptyServiceIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.input, alignItems: 'center', justifyContent: 'center' },
  emptyServiceEmoji: { fontSize: 24, lineHeight: 30 },
  routeChips: { gap: 8, paddingRight: 4 },
  routeChip: {
    minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border,
  },
  routeChipActive: { backgroundColor: UI.primary, borderColor: UI.primary },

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

  noticesCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface,
    borderRadius: 18, borderWidth: 1, borderColor: UI.border, padding: 14,
  },
  noticesIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  noticesEmoji: { fontSize: 21, lineHeight: 27 },
  noticesArrow: { fontSize: 24, lineHeight: 28, color: UI.muted, fontWeight: '800' },
  tutorialsCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.tint,
    borderRadius: 18, borderWidth: 1, borderColor: UI.tintStrong, padding: 14,
  },
  tutorialsIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.surface, alignItems: 'center', justifyContent: 'center' },
  tutorialsEmoji: { fontSize: 21, lineHeight: 27 },

  homeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  homeIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  homeEmoji: { fontSize: 23, lineHeight: 29 },
  pickupBox: { gap: 3, backgroundColor: UI.input, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border },
  pickupTag: { color: UI.muted, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1.1 },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  etaValue: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: UI.ink, letterSpacing: -0.4 },
  etaLabel: { fontSize: 11.5, lineHeight: 16, color: UI.muted, fontWeight: '600' },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  introEmoji: { fontSize: 23, lineHeight: 29 },

  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitTag: { color: 'rgba(255,255,255,0.8)', fontSize: 10.5, lineHeight: 15, fontWeight: '800', letterSpacing: 1.2 },
  benefitTitle: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  benefitText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  benefitEmoji: { fontSize: 46, lineHeight: 56 },
});

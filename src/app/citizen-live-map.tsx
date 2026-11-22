import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge } from '@/components/ui/app-ui';
import { CitizenMenu } from '@/components/ui/citizen-menu';
import { LiveFleetMap } from '@/components/fleet-map';
import { routeStatus } from '@/lib/models';
import { fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import { useSimulation } from '@/lib/simulation';
import { useRemoteData } from '@/hooks/use-remote-data';
import { homeCoordinate, loadHomeAddress, type HomeAddress } from '@/lib/home-address';
import {
  DEMO_ROUTES, TRUCK_SPEED_MPS, isCoordinate, type Coordinate,
  vehicleOutside, vehiclePosition,
} from '@/lib/georeferencing';
import { cardShadow, softShadow, UI } from '@/constants/theme';

/** Hora local en formato 12 h, como la tarjeta del camión del mapa en vivo. */
function clock(value: Date) {
  const hours = value.getHours();
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Mapa en vivo a pantalla completa del ciudadano: vista de calles o satélite,
 * botones de inicio, información y menú, y tarjeta del camión de la ruta.
 */
export default function CitizenLiveMapScreen() {
  const params = useLocalSearchParams<{ routeId?: string }>();
  const insets = useSafeAreaInsets();
  const { profile } = useSession();
  const { fleet, assignedRouteId } = useSimulation();
  const { data: reports } = useRemoteData(fetchReports, []);
  const route = DEMO_ROUTES.find((r) => r.id === params.routeId) ?? DEMO_ROUTES.find((r) => r.id === assignedRouteId) ?? DEMO_ROUTES[0];
  const truck = fleet.find((v) => v.routeId === route.id) ?? fleet[0];
  const position = vehiclePosition(truck);
  const outside = vehicleOutside(truck);
  const moving = truck.status === 'en_curso';
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showRoutes, setShowRoutes] = useState(true);
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [myLocation, setMyLocation] = useState<Coordinate | null>(null);
  const [focusCoordinate, setFocusCoordinate] = useState<Coordinate | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [cardHeight, setCardHeight] = useState(0);

  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    void loadHomeAddress(profile.id).then((value) => { if (active) setHome(value); });
    return () => { active = false; };
  }, [profile?.id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const goHome = async () => {
    setHint('');
    if (home) {
      setFocusCoordinate(homeCoordinate(home));
      setFocusSignal((n) => n + 1);
      return;
    }
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Permite el acceso a tu ubicación o guarda tu casa en “Mi domicilio y reportes”.');
      const coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setMyLocation(point);
      setFocusCoordinate(point);
      setFocusSignal((n) => n + 1);
    } catch (e) {
      setHint(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.');
    } finally {
      setLocating(false);
    }
  };

  const extraMarkers = myLocation && isCoordinate(myLocation)
    ? [{ id: 'mi-ubicacion', title: 'Mi ubicación', kind: 'user' as const, coordinate: myLocation }]
    : [];
  const connection = moving ? 'En línea' : truck.status === 'completada' ? 'Finalizado' : 'Desconectado';

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <LiveFleetMap routeId={route.id} reports={reports} home={home ? homeCoordinate(home) : null}
      extraMarkers={extraMarkers}
      mapType={mapType} showRoutes={showRoutes} viewportKey={`vivo:${route.id}`}
      chromeBottomInset={cardHeight + Math.max(insets.bottom, 12) + 14}
      recenterSignal={recenterSignal} focusSignal={focusSignal} focusCoordinate={focusCoordinate} />

    <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: insets.top + 8 }]}>
      <View pointerEvents="box-none" style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8} onPress={goBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <Text style={styles.backIcon}>←</Text>
        </Pressable>

        <View style={styles.segment} accessibilityRole="tablist">
          {([['roadmap', '🗺️', 'Mapa'], ['satellite', '🛰️', 'Satélite']] as const).map(([value, icon, label]) => {
            const active = mapType === value;
            return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }}
              aria-pressed={active} accessibilityLabel={label} onPress={() => setMapType(value)}
              style={({ pressed }) => [styles.segmentItem, active && styles.segmentItemActive, pressed && styles.pressed]}>
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{icon} {label}</Text>
            </Pressable>;
          })}
        </View>

        <CitizenMenu variant="overlay" active="Mapa en vivo" />
      </View>

      <View pointerEvents="box-none" style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel={home ? 'Centrar en mi casa' : 'Centrar en mi ubicación'}
          disabled={locating} onPress={() => void goHome()}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed, locating && styles.disabled]}>
          <Text style={styles.toolIcon}>⌂</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Información del mapa"
          onPress={() => setInfoOpen(true)}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <Text style={styles.toolIcon}>ⓘ</Text>
        </Pressable>
      </View>

      {hint ? <View style={styles.hint}>
        <Text type="small" style={styles.hintText}>{hint}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Guardar mi casa" onPress={() => router.push('/citizen-map')}>
          <Text type="smallBold" style={styles.hintAction}>Mi domicilio</Text>
        </Pressable>
      </View> : null}
    </View>

    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.card} onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}>
        <View style={styles.cardIcon}><Text style={styles.cardEmoji}>🚛</Text></View>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle} numberOfLines={1}>{truck ? route.truck : 'Sin camión'}</Text>
          <View style={styles.connection}>
            <View style={[styles.connectionDot, { backgroundColor: moving ? UI.primary : UI.muted }]} />
            <Text style={styles.connectionText}>{connection}</Text>
          </View>
        </View>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>{route.name} · {route.sector}</Text>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{moving ? (TRUCK_SPEED_MPS * 3.6).toFixed(1) : '0.0'} km/h</Text>
            <Text style={styles.statLabel}>Velocidad</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statValue}>{clock(now)}</Text>
            <Text style={styles.statLabel}>Última vez</Text>
          </View>
        </View>

        <AppButton title={showRoutes ? 'Ocultar ruta del mapa' : 'Mostrar ruta del mapa'}
          variant={showRoutes ? 'danger' : 'primary'} onPress={() => setShowRoutes((value) => !value)} />
      </View>
    </View>

    <Modal visible={infoOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setInfoOpen(false)}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar información" style={StyleSheet.absoluteFill}
          onPress={() => setInfoOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll} contentContainerStyle={styles.sheetContent}>
            <Text type="subtitle">Información del mapa</Text>
            <Text type="small" themeColor="textSecondary">
              Vista de calles y satélite del distrito de Pillcomarca. Los camiones y rutas se mueven con GPS simulado para pruebas.
            </Text>

            <View style={styles.infoRow}>
              <Text type="smallBold">Camión</Text>
              <Text type="small" themeColor="textSecondary">{route.truck} · {route.name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Horario</Text>
              <Text type="small" themeColor="textSecondary">{route.schedule} · {route.days}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Recorrido</Text>
              <Text type="small" themeColor="textSecondary">{route.streets}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Estado</Text>
              <Badge tone={moving && !outside ? 'green' : outside ? 'amber' : 'gray'} dot>
                {outside ? 'Fuera de ruta' : routeStatus(truck.status)}
              </Badge>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Posición</Text>
              <Text type="small" themeColor="textSecondary">{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Reportes</Text>
              <Text type="small" themeColor="textSecondary">{reports.length} en la comunidad</Text>
            </View>

            <View style={styles.legend}>
              {['🚛 Camión', '🔴 Punto crítico', '♻️ Reciclaje', '🏠 Mi casa', '┄ Geocerca'].map((item) => (
                <View key={item} style={styles.legendItem}><Text style={styles.legendText}>{item}</Text></View>
              ))}
            </View>

            <AppButton icon="⌖" title="Centrar el mapa" variant="secondary"
              onPress={() => { setInfoOpen(false); setRecenterSignal((n) => n + 1); }} />
            <AppButton icon="📍" title="Reportar un punto crítico"
              onPress={() => { setInfoOpen(false); router.push('/citizen-map'); }} />
            <AppButton title="Cerrar" variant="outline" onPress={() => setInfoOpen(false)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#E8EEEB' },

  overlay: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  backButton: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  backIcon: { color: '#FFFFFF', fontSize: 24, lineHeight: 30, fontWeight: '800' },

  segment: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, padding: 3, gap: 2, ...cardShadow },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentItemActive: { backgroundColor: UI.primary },
  segmentText: { color: UI.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  segmentTextActive: { color: '#FFFFFF' },

  tools: { alignSelf: 'flex-end', gap: 10, marginTop: 2 },
  tool: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...cardShadow },
  toolIcon: { color: UI.primaryDark, fontSize: 23, lineHeight: 28, fontWeight: '800' },
  disabled: { opacity: 0.55 },

  hint: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  hintText: { flex: 1, color: UI.ink },
  hintAction: { color: UI.primaryDark },

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 14, gap: 8, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  cardIcon: { position: 'absolute', top: -25, alignSelf: 'center', width: 50, height: 50, borderRadius: 25, backgroundColor: UI.primary, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  cardEmoji: { fontSize: 22, lineHeight: 28 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  cardTitle: { color: UI.ink, fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.2 },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  connectionDot: { width: 7, height: 7, borderRadius: 4 },
  connectionText: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '700' },

  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  stat: { flex: 1, alignItems: 'center', gap: 1 },
  statValue: { color: UI.ink, fontSize: 19, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3 },
  statLabel: { color: UI.muted, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  statDivider: { width: 1, height: 30, backgroundColor: UI.border },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '82%', backgroundColor: UI.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: UI.border, paddingTop: 8, ...cardShadow },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: UI.border, marginBottom: 6 },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { paddingHorizontal: 18, paddingBottom: 8, gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legendItem: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  legendText: { fontSize: 10.5, lineHeight: 15, color: UI.muted, fontWeight: '700' },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

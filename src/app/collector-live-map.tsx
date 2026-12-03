import { useEffect, useMemo, useState } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Notice } from '@/components/ui/app-ui';
import { ConductorMenu } from '@/components/ui/conductor-menu';
import { LiveFleetMap } from '@/components/fleet-map';
import { routeStatus } from '@/lib/models';
import { fetchReports } from '@/lib/reports';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useSimulation } from '@/lib/simulation';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, TRUCK_SPEED_MPS, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { cardShadow, softShadow, UI } from '@/constants/theme';

/** Hora local en formato 12 h para la tarjeta del recorrido. */
function clock(value: Date) {
  const hours = value.getHours();
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Mapa del conductor a pantalla completa: vista de calles o satélite, controles
 * de recentrado, información de la ruta y tarjeta de la unidad asignada.
 */
export default function CollectorLiveMapScreen() {
  const insets = useSafeAreaInsets();
  const { fleet, assignedRouteId } = useSimulation();
  const { data: reports, error, refresh } = useRemoteData(fetchReports, []);
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId) ?? DEMO_ROUTES[0];
  const vehicle = fleet.find((v) => v.routeId === route.id) ?? fleet[0];
  const { positions } = useLiveFleet();
  const liveCandidate = positions[route.id];
  const livePosition = liveCandidate && isLivePositionFresh(liveCandidate) ? liveCandidate : null;
  const position = livePosition
    ? { latitude: livePosition.latitude, longitude: livePosition.longitude }
    : vehiclePosition(vehicle);
  const outside = livePosition ? livePosition.outside : vehicleOutside(vehicle);
  const running = livePosition ? livePosition.status === 'en_curso' : vehicle.status === 'en_curso';
  const finished = livePosition ? livePosition.status === 'completada' : vehicle.status === 'completada';
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showRoutes, setShowRoutes] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [cardHeight, setCardHeight] = useState(0);
  const [cardCollapsed, setCardCollapsed] = useState(false);

  /** Deslizar la tarjeta hacia abajo la minimiza; deslizar el resumen hacia arriba la expande. */
  const collapsePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy > 26) setCardCollapsed(true); },
  }), []);
  const expandPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy < -6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy < -26) setCardCollapsed(false); },
  }), []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/collector-route'));
  const connection = running ? (livePosition ? 'En vivo' : 'En línea') : finished ? 'Finalizado' : 'Desconectado';

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <LiveFleetMap routeId={route.id} reports={reports} mapType={mapType} showRoutes={showRoutes}
      showSegregationHouses={false}
      viewportKey={`conductor-vivo:${route.id}`}
      chromeBottomInset={cardHeight + Math.max(insets.bottom, 12) + 14}
      recenterSignal={recenterSignal} />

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

        <ConductorMenu active="Mapa en vivo" />
      </View>

      <View pointerEvents="box-none" style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel="Centrar en el camión"
          onPress={() => setRecenterSignal((n) => n + 1)}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <Text style={styles.toolIcon}>⌖</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Información del mapa"
          onPress={() => setInfoOpen(true)}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <Text style={styles.toolIcon}>ⓘ</Text>
        </Pressable>
      </View>
    </View>

    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}>
        {cardCollapsed ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Expandir tarjeta del camión"
            accessibilityHint="También puedes deslizarla hacia arriba"
            onPress={() => setCardCollapsed(false)} {...expandPan.panHandlers}
            style={({ pressed }) => [styles.collapsedCard, pressed && styles.pressed]}>
            <View style={styles.collapsedIcon}><Text style={styles.cardEmoji}>🚛</Text></View>
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text style={styles.collapsedTitle} numberOfLines={1}>{route.truck}</Text>
              <Text style={styles.collapsedMeta} numberOfLines={1}>{connection} · {route.name}</Text>
            </View>
            <View style={styles.collapsedExpand}>
              <Text style={styles.collapsedChevron}>⌃</Text>
              <Text style={styles.collapsedExpandText}>Ver</Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.card} {...collapsePan.panHandlers}>
            <View style={styles.cardIcon}><Text style={styles.cardEmoji}>🚛</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Minimizar tarjeta"
              accessibilityHint="También puedes deslizar la tarjeta hacia abajo" hitSlop={10}
              onPress={() => setCardCollapsed(true)}
              style={({ pressed }) => [styles.collapseButton, pressed && styles.pressed]}>
              <Text style={styles.collapseIcon}>⌄</Text>
            </Pressable>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle} numberOfLines={1}>{route.truck}</Text>
              <View style={styles.connection}>
                <View style={[styles.connectionDot, { backgroundColor: running ? UI.primary : UI.muted }]} />
                <Text style={styles.connectionText}>{connection}</Text>
              </View>
            </View>
            <Text type="small" themeColor="textSecondary" numberOfLines={1}>{route.name} · {route.sector}</Text>

            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{running ? (TRUCK_SPEED_MPS * 3.6).toFixed(1) : '0.0'} km/h</Text>
                <Text style={styles.statLabel}>Velocidad</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statValue}>{outside ? 'Fuera' : 'Dentro'}</Text>
                <Text style={styles.statLabel}>Geocerca</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.stat}>
                <Text style={styles.statValue}>{clock(now)}</Text>
                <Text style={styles.statLabel}>Última vez</Text>
              </View>
            </View>

            <AppButton title="Ver mi recorrido" icon="🚛" onPress={() => router.push('/collector-route')} />
            <Text style={styles.collapseHint}>Toca ⌄ o desliza la tarjeta hacia abajo para minimizarla</Text>
          </View>
        )}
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
              Vista de calles y satélite del distrito de Pillcomarca. El camión y la ruta se muestran como referencia del servicio.
            </Text>

            <View style={styles.infoRow}>
              <Text type="smallBold">Ruta</Text>
              <Text type="small" themeColor="textSecondary">{route.name} · {route.truck}</Text>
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
              <Badge tone={running && !outside ? 'green' : outside ? 'amber' : 'gray'} dot>
                {outside ? 'Fuera de geocerca' : routeStatus(livePosition?.status ?? vehicle.status)}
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

            {error ? <Notice error>No pudimos cargar los reportes de la comunidad. Intenta actualizar.</Notice> : null}

            <View style={styles.legend}>
              {['🚛 Camión', '❗ Punto crítico', '♻️ Punto de acopio', '┄ Geocerca'].map((item) => (
                <View key={item} style={styles.legendItem}><Text style={styles.legendText}>{item}</Text></View>
              ))}
            </View>

            <AppButton icon="⌖" title="Centrar el mapa" variant="secondary"
              onPress={() => { setInfoOpen(false); setRecenterSignal((n) => n + 1); }} />
            <AppButton icon={showRoutes ? '⌁' : '⌁'} title={showRoutes ? 'Ocultar ruta del mapa' : 'Mostrar ruta del mapa'}
              variant="secondary" onPress={() => setShowRoutes((value) => !value)} />
            <AppButton icon="🔄" title="Actualizar reportes" variant="outline" onPress={refresh} />
            <AppButton title="Cerrar" variant="outline" onPress={() => setInfoOpen(false)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#E9EFF7' },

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

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 14, gap: 10, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  collapseButton: { position: 'absolute', top: 10, right: 10, width: 36, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border },
  collapseIcon: { color: UI.primaryDark, fontSize: 18, lineHeight: 20, fontWeight: '800' },
  collapseHint: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600', textAlign: 'center', marginTop: -2 },
  collapsedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  collapsedIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center', ...softShadow },
  collapsedTitle: { color: UI.ink, fontSize: 15, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
  collapsedMeta: { color: UI.muted, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  collapsedExpand: { flexDirection: 'row', alignItems: 'center', gap: 1, paddingHorizontal: 4 },
  collapsedChevron: { color: UI.primaryDark, fontSize: 20, lineHeight: 24, fontWeight: '800' },
  collapsedExpandText: { color: UI.primaryDark, fontSize: 11, lineHeight: 16, fontWeight: '800' },
  cardIcon: { position: 'absolute', top: -25, alignSelf: 'center', width: 50, height: 50, borderRadius: 25, backgroundColor: UI.primary, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  cardEmoji: { fontSize: 22, lineHeight: 28 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  cardTitle: { color: UI.ink, fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.2 },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  connectionDot: { width: 7, height: 7, borderRadius: 4 },
  connectionText: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '700' },

  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2 },
  stat: { flex: 1, alignItems: 'center', gap: 1 },
  statValue: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3 },
  statLabel: { color: UI.muted, fontSize: 11, lineHeight: 16, fontWeight: '600' },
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

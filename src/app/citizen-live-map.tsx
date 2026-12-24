import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Field, Notice } from '@/components/ui/app-ui';
import { CitizenMenu } from '@/components/ui/citizen-menu';
import { LiveFleetMap } from '@/components/fleet-map';
import { LocationPicker } from '@/components/location-picker';
import { routeStatus } from '@/lib/models';
import { fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useSimulation } from '@/lib/simulation';
import { useRemoteData } from '@/hooks/use-remote-data';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { homeCoordinate, homeRoute, loadHomeAddress, saveHomeAddress, type HomeAddress } from '@/lib/home-address';
import {
  TRUCK_SPEED_MPS, arrivalTo, isCoordinate, type Coordinate,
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
  const { routes: appRoutes } = useAppRoutes();
  const { data: reports, refresh: refreshReports } = useRemoteData(fetchReports, []);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const activeRouteId = selectedRouteId
    ?? appRoutes.find((r) => r.id === params.routeId)?.id
    ?? appRoutes.find((r) => r.id === assignedRouteId)?.id
    ?? appRoutes[0].id;
  const route = appRoutes.find((r) => r.id === activeRouteId) ?? appRoutes[0];
  const truck = fleet.find((v) => v.routeId === route.id) ?? fleet[0];
  const { positions } = useLiveFleet();
  const hasRealFleet = Object.keys(positions).length > 0;
  const liveCandidate = positions[route.id];
  const livePosition = liveCandidate && isLivePositionFresh(liveCandidate) ? liveCandidate : null;
  const noSignal = hasRealFleet && !livePosition;
  const position = livePosition
    ? { latitude: livePosition.latitude, longitude: livePosition.longitude }
    : noSignal ? null : vehiclePosition(truck);
  const outside = livePosition ? livePosition.outside : vehicleOutside(truck);
  const moving = noSignal ? false : livePosition ? livePosition.status === 'en_curso' : truck.status === 'en_curso';
  const finished = noSignal ? false : livePosition ? livePosition.status === 'completada' : truck.status === 'completada';
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showRoutes, setShowRoutes] = useState(true);
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [focusCoordinate, setFocusCoordinate] = useState<Coordinate | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [destOpen, setDestOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [destLabel, setDestLabel] = useState('');
  const [destPoint, setDestPoint] = useState<Coordinate | null>(null);
  const [destBusy, setDestBusy] = useState(false);
  const [destLocating, setDestLocating] = useState(false);
  const [destError, setDestError] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [routesOpen, setRoutesOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [cardHeight, setCardHeight] = useState(0);
  const [cardCollapsed, setCardCollapsed] = useState(false);

  /** Deslizar la tarjeta hacia abajo la minimiza; deslizar el resumen hacia arriba la expande. */
  const collapsePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy > 26) setCardCollapsed(true); },
  }), [setCardCollapsed]);
  const expandPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy < -6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy < -26) setCardCollapsed(false); },
  }), [setCardCollapsed]);

  const loadHome = useCallback(() => {
    if (!profile?.id) return () => {};
    let active = true;
    void loadHomeAddress(profile.id).then((value) => { if (active) setHome(value); });
    return () => { active = false; };
  }, [profile]);
  useFocusEffect(loadHome);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Refresca los reportes ciudadanos mientras el mapa en vivo está abierto.
  useEffect(() => {
    const timer = setInterval(() => refreshReports(), 20000);
    return () => clearInterval(timer);
  }, [refreshReports]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const homeInfo = home ? homeRoute(home) : null;
  const homeTruck = homeInfo ? fleet.find((v) => v.routeId === homeInfo.id) : null;
  const homeArrival = home && homeTruck ? arrivalTo(homeTruck, homeCoordinate(home)) : null;

  const openDestination = () => {
    setDestLabel(home?.label ?? '');
    setDestPoint(home ? homeCoordinate(home) : null);
    setDestError('');
    setDestOpen(true);
  };

  const goHome = () => {
    if (home) {
      setFocusCoordinate(homeCoordinate(home));
      setFocusSignal((n) => n + 1);
      return;
    }
    openDestination();
  };

  const locateDestination = async () => {
    setDestLocating(true); setDestError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Permite el acceso a tu ubicación o elige el punto en el mapa.');
      const coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
      setDestPoint({ latitude: coords.latitude, longitude: coords.longitude });
    } catch (e) {
      setDestError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.');
    } finally { setDestLocating(false); }
  };

  const saveDestination = async () => {
    if (!profile?.id) { setDestOpen(false); goToLogin('register'); return; }
    if (!destPoint || !isCoordinate(destPoint)) { setDestError('Primero marca tu ubicación con el GPS o elige el punto en el mapa.'); return; }
    setDestBusy(true); setDestError('');
    try {
      const saved = await saveHomeAddress(profile.id, destLabel, destPoint);
      setHome(saved);
      setFocusCoordinate(destPoint);
      setFocusSignal((n) => n + 1);
      setDestOpen(false);
    } catch {
      setDestError('No pudimos guardar tu ubicación. Inténtalo otra vez.');
    } finally { setDestBusy(false); }
  };

  const connection = noSignal ? 'Sin señal' : moving ? (livePosition ? 'En vivo' : 'En línea') : finished ? 'Finalizado' : 'Desconectado';

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <LiveFleetMap routeId={route.id} reports={reports} home={home ? homeCoordinate(home) : null}
      mapType={mapType} showRoutes={showRoutes} showSegregationHouses={false} viewportKey={`vivo:${route.id}`}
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
        <Pressable accessibilityRole="button" accessibilityLabel={home ? 'Centrar en mi punto de recolección' : 'Definir mi punto de recolección'}
          onPress={goHome}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <Text style={styles.toolIcon}>⌂</Text>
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
              <Text style={styles.collapsedTitle} numberOfLines={1}>{noSignal ? 'Sin señal' : truck ? route.truck : 'Sin camión'}</Text>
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
              <Text style={styles.cardTitle} numberOfLines={1}>{noSignal ? 'Sin señal' : truck ? route.truck : 'Sin camión'}</Text>
              <View style={styles.connection}>
                <View style={[styles.connectionDot, { backgroundColor: moving ? UI.primary : UI.muted }]} />
                <Text style={styles.connectionText}>{connection}</Text>
              </View>
            </View>
            <Text type="small" themeColor="textSecondary" numberOfLines={1}>{route.name} · {route.sector}</Text>

            <Pressable accessibilityRole="button" accessibilityLabel="Elegir otra ruta para ver en el mapa"
              onPress={() => setRoutesOpen(true)}
              style={({ pressed }) => [styles.routePickerRow, pressed && styles.pressed]}>
              <View style={[styles.routePickerDot, { backgroundColor: route.color }]} />
              <View style={styles.routePickerText}>
                <Text style={styles.routePickerLabel}>Ruta que estás viendo</Text>
                <Text style={styles.routePickerValue} numberOfLines={1}>{route.name} · {route.truck}</Text>
              </View>
              <Text style={styles.routePickerAction}>Cambiar ruta</Text>
            </Pressable>

            <Pressable accessibilityRole="button" onPress={openDestination}
              accessibilityLabel={home ? 'Cambiar mi punto de recolección' : 'Definir mi punto de recolección'}
              style={({ pressed }) => [styles.destinationRow, pressed && styles.pressed]}>
              <View style={styles.destinationIcon}><Text style={styles.destinationEmoji}>📍</Text></View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={styles.destinationTitle} numberOfLines={1}>{home?.label || 'Definir mi ubicación de recolección'}</Text>
                <Text style={styles.destinationMeta} numberOfLines={1}>
                  {home && homeInfo
                    ? homeArrival
                      ? (homeArrival.passed ? `La próxima visita sigue el cronograma · ${homeInfo.truck}` : `Llega en ≈ ${homeArrival.minutes} min · ${homeInfo.truck}`)
                      : `${homeInfo.name} · ${homeInfo.truck}`
                    : 'Toca aquí para que el camión llegue a tu punto'}
                </Text>
              </View>
              <Text style={styles.destinationAction}>{home ? 'Cambiar' : 'Definir'}</Text>
            </Pressable>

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
              Vista de calles y satélite del distrito de Pillcomarca. Los camiones y rutas se muestran como referencia del servicio.
              Los reportes ciudadanos y las alertas enviadas por los conductores aparecen como puntos rojos en el mapa.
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
                {outside ? 'Fuera de ruta' : routeStatus(livePosition?.status ?? truck.status)}
              </Badge>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Posición</Text>
              <Text type="small" themeColor="textSecondary">{position ? `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}` : 'Sin señal'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text type="smallBold">Reportes</Text>
              <Text type="small" themeColor="textSecondary">{reports.length} en la comunidad</Text>
            </View>

            <View style={styles.legend}>
              {['🚛 Camión', '🔴 Punto crítico / alerta', '♻️ Punto de acopio', '📍 Mi punto', '┄ Geocerca'].map((item) => (
                <View key={item} style={styles.legendItem}><Text style={styles.legendText}>{item}</Text></View>
              ))}
            </View>

            <AppButton icon="⌖" title="Centrar el mapa" variant="secondary"
              onPress={() => { setInfoOpen(false); setRecenterSignal((n) => n + 1); }} />
            <AppButton icon="🛣️" title="Ver otras rutas" variant="secondary"
              onPress={() => { setInfoOpen(false); setRoutesOpen(true); }} />
            <AppButton icon="📍" title="Reportar un punto crítico"
              onPress={() => { setInfoOpen(false); router.push('/alert-residuos'); }} />
            <AppButton title="Cerrar" variant="outline" onPress={() => setInfoOpen(false)} />
          </ScrollView>
        </View>
      </View>
    </Modal>

    <Modal visible={destOpen} transparent animationType="slide" statusBarTranslucent
      onRequestClose={() => { if (!destBusy) setDestOpen(false); }}>
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar ubicación" style={StyleSheet.absoluteFill}
          onPress={() => { if (!destBusy) setDestOpen(false); }} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text type="subtitle">Mi punto de recolección</Text>
            <Text type="small" themeColor="textSecondary">
              Guarda la dirección exacta donde quieres que el camión recoja tus residuos. Usa tu GPS o elige el punto en el mapa.
            </Text>

            <Field label="Dirección o referencia" icon="📍" placeholder="Ej. Jr. Los Álamos 145, Cayhuayna"
              value={destLabel} onChangeText={setDestLabel} editable={!destBusy} maxLength={120} />

            <Pressable accessibilityRole="button" accessibilityLabel="Marcar mi punto en el mapa"
              accessibilityHint="Abre el mapa para elegir el punto exacto con el chinche"
              onPress={() => { setDestError(''); setDestOpen(false); setPickerOpen(true); }}
              style={({ pressed }) => [styles.destPointBox, pressed && styles.pressed]}>
              <Text style={styles.destPointIcon}>📌</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text type="smallBold">{destPoint && isCoordinate(destPoint) ? 'Punto marcado' : 'Aún no marcas tu punto'}</Text>
                <Text type="small" themeColor="textSecondary">
                  {destPoint && isCoordinate(destPoint)
                    ? `${destPoint.latitude.toFixed(5)}, ${destPoint.longitude.toFixed(5)}`
                    : 'Toca aquí para marcar el punto exacto, aunque no estés ahí.'}
                </Text>
              </View>
              <Text style={styles.destPointAction}>{destPoint && isCoordinate(destPoint) ? 'Cambiar' : 'Marcar'}</Text>
            </Pressable>

            <AppButton icon="📍" title={destLocating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}
              variant="secondary" loading={destLocating} disabled={destBusy} onPress={() => void locateDestination()} />
            <AppButton icon="🗺️" title="Elegir el punto en el mapa" variant="outline" disabled={destBusy}
              onPress={() => { setDestError(''); setDestOpen(false); setPickerOpen(true); }} />

            {destError ? <Notice error>{destError}</Notice> : null}
            <AppButton icon="✓" title="Guardar mi ubicación" loading={destBusy} disabled={destLocating}
              onPress={() => void saveDestination()} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>

    <LocationPicker key={pickerOpen ? 'abierto' : 'cerrado'} visible={pickerOpen} value={destPoint}
      home={home ? homeCoordinate(home) : null}
      onClose={() => { setPickerOpen(false); setDestOpen(true); }}
      onConfirm={(coordinate) => { setDestPoint(coordinate); setPickerOpen(false); setDestOpen(true); }} />

    <Modal visible={routesOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setRoutesOpen(false)}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar rutas" style={StyleSheet.absoluteFill}
          onPress={() => setRoutesOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll} contentContainerStyle={styles.sheetContent}>
            <Text type="subtitle">Elige la ruta que quieres ver</Text>
            <Text type="small" themeColor="textSecondary">
              Toca una ruta para ver su recorrido, su camión y su horario en el mapa.
            </Text>
            {appRoutes.map((item) => {
              const active = item.id === route.id;
              const itemVehicle = fleet.find((v) => v.routeId === item.id);
              const itemLive = positions[item.id];
              const status = itemLive && isLivePositionFresh(itemLive) ? itemLive.status : itemVehicle?.status;
              return <Pressable key={item.id} accessibilityRole="button"
                accessibilityLabel={`Ver ${item.name}, ${item.sector}`}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setSelectedRouteId(item.id);
                  setRoutesOpen(false);
                  setCardCollapsed(false);
                }}
                style={({ pressed }) => [styles.routeOption, active && styles.routeOptionActive, pressed && styles.pressed]}>
                <View style={[styles.routeDot, { backgroundColor: item.color }]} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text type="smallBold">{item.name} · {item.truck}</Text>
                  <Text type="small" themeColor="textSecondary" numberOfLines={2}>{item.sector}</Text>
                  <Text style={styles.routeOptionMeta}>
                    {item.days} · {item.schedule}{status ? ` · ${routeStatus(status)}` : ''}
                  </Text>
                </View>
                <Text style={[styles.routeCheck, !active && styles.routeCheckIdle]}>{active ? '✓' : '›'}</Text>
              </Pressable>;
            })}
            <AppButton title="Cerrar" variant="outline" onPress={() => setRoutesOpen(false)} />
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 16, paddingTop: 30, paddingBottom: 14, gap: 8, borderWidth: 1, borderColor: UI.border, ...cardShadow },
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

  routePickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.tint, borderRadius: 14, borderWidth: 1, borderColor: UI.tintStrong, paddingHorizontal: 11, paddingVertical: 9 },
  routePickerDot: { width: 12, height: 12, borderRadius: 6 },
  routePickerText: { flex: 1, minWidth: 0, gap: 1 },
  routePickerLabel: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  routePickerValue: { color: UI.ink, fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  routePickerAction: { color: UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '800' },

  destinationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 10, paddingVertical: 9 },
  destinationIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  destinationEmoji: { fontSize: 16, lineHeight: 22 },
  destinationTitle: { color: UI.ink, fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  destinationMeta: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },
  destinationAction: { color: UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '800' },
  destPointBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  destPointIcon: { fontSize: 18, lineHeight: 24 },
  destPointAction: { color: UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '800' },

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
  routeOption: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  routeOptionActive: { borderColor: UI.primary, backgroundColor: UI.tint, borderWidth: 2 },
  routeDot: { width: 14, height: 14, borderRadius: 7 },
  routeOptionMeta: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },
  routeCheck: { color: UI.primaryDark, fontSize: 18, lineHeight: 22, fontWeight: '800' },
  routeCheckIdle: { color: UI.muted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legendItem: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  legendText: { fontSize: 10.5, lineHeight: 15, color: UI.muted, fontWeight: '700' },

  pressed: { opacity: 0.85 },
});

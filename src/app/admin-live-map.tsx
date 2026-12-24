import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { LiveFleetMap } from '@/components/fleet-map';
import { DEMO_ROUTES } from '@/lib/georeferencing';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { routeStatus } from '@/lib/models';
import { fetchReports } from '@/lib/reports';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { devicePlateForRoute } from '@/lib/gps-devices';
import { useSimulation } from '@/lib/simulation';
import { useRemoteData } from '@/hooks/use-remote-data';
import { useGpsDevices } from '@/hooks/use-gps-devices';
import { cardShadow, UI } from '@/constants/theme';

type MapService = 'segregacion' | 'general';

/**
 * Mapa operativo a pantalla completa para administración: permite elegir el
 * tipo de servicio (segregación o camión recolector) y la ruta que se desea
 * ver, con sus camiones, reportes ciudadanos y casas empadronadas.
 */
export default function AdminLiveMapScreen() {
  const insets = useSafeAreaInsets();
  const { data: reports, refresh } = useRemoteData(fetchReports, []);
  const { fleet } = useSimulation();
  const { positions } = useLiveFleet();
  const gps = useGpsDevices();
  const { routes: appRoutes } = useAppRoutes();
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showRoutes, setShowRoutes] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [service, setService] = useState<MapService>('segregacion');
  const [routeId, setRouteId] = useState(DEMO_ROUTES[0].id);
  const [bottomInset, setBottomInset] = useState(0);

  const serviceRoutes = appRoutes.filter((route) => route.service === service);
  const activeRoute = serviceRoutes.find((route) => route.id === routeId) ?? serviceRoutes[0] ?? null;
  const activeVehicle = activeRoute ? fleet.find((vehicle) => vehicle.routeId === activeRoute.id) : null;
  const activeLive = activeRoute ? positions[activeRoute.id] : undefined;
  const activeStatus = activeLive && isLivePositionFresh(activeLive) ? activeLive.status : activeVehicle?.status;
  const activePlate = devicePlateForRoute(gps.devices, activeRoute?.id) || activeLive?.vehicle?.trim() || '';

  useEffect(() => {
    const timer = setInterval(() => refresh(), 20000);
    return () => clearInterval(timer);
  }, [refresh]);

  const changeService = (next: MapService) => {
    if (next === service) return;
    setService(next);
    const routes = appRoutes.filter((route) => route.service === next);
    if (!routes.some((route) => route.id === routeId)) setRouteId(routes[0]?.id ?? '');
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/admin-dashboard'));

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <LiveFleetMap reports={reports} routeId={activeRoute?.id} service={service}
      mapType={mapType} showRoutes={showRoutes} showSegregationHouses={service === 'segregacion'}
      viewportKey={`admin-vivo:${service}:${activeRoute?.id || 'sin-ruta'}`}
      chromeBottomInset={bottomInset + Math.max(insets.bottom, 12) + 12} recenterSignal={recenterSignal} />

    <View pointerEvents="box-none" style={[styles.overlay, { paddingTop: insets.top + 8 }]}>
      <View pointerEvents="box-none" style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Volver al panel" hitSlop={8} onPress={goBack}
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

        <Pressable accessibilityRole="button" accessibilityLabel="Centrar el mapa"
          onPress={() => setRecenterSignal((n) => n + 1)}
          style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
          <Text style={styles.toolIcon}>⌖</Text>
        </Pressable>
      </View>

      <View style={styles.pickerPanel}>
        <View style={styles.serviceRow} accessibilityRole="tablist">
          {([['segregacion', '♻️', 'Segregación'], ['general', '🚛', 'Camión recolector']] as const).map(([value, icon, label]) => {
            const active = service === value;
            return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: active }}
              aria-pressed={active} accessibilityLabel={label} onPress={() => changeService(value)}
              style={({ pressed }) => [styles.serviceOption, active && styles.serviceOptionActive, pressed && styles.pressed]}>
              <Text style={[styles.serviceText, active && styles.serviceTextActive]}>{icon} {label}</Text>
            </Pressable>;
          })}
        </View>

        {serviceRoutes.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.routeChips}>
          {serviceRoutes.map((route) => {
            const active = route.id === activeRoute?.id;
            return <Pressable key={route.id} accessibilityRole="button"
              accessibilityLabel={`Ver ${route.name}, ${route.sector}`}
              accessibilityState={{ selected: active }} onPress={() => setRouteId(route.id)}
              style={({ pressed }) => [styles.routeChip, active && styles.routeChipActive, pressed && styles.pressed]}>
              <View style={[styles.routeDot, { backgroundColor: active ? '#FFFFFF' : route.color }]} />
              <Text style={[styles.routeChipText, active && styles.routeChipTextActive]}>{route.name}</Text>
            </Pressable>;
          })}
        </ScrollView> : <Text style={styles.emptyRoutes}>
          La municipalidad aún no ha registrado rutas de camión recolector.
        </Text>}
        {activeRoute ? <Text style={styles.activeSummary} numberOfLines={1}>
          Ruta activa: {activeRoute.name} · Placa {activePlate || 'sin asignar'}
        </Text> : null}
      </View>
    </View>

    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.bottomBar} onLayout={(event) => setBottomInset(event.nativeEvent.layout.height)}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={styles.bottomTitle}>Mapa en vivo · Pillcomarca</Text>
          <Text style={styles.bottomMeta} numberOfLines={1}>
            {activeRoute
              ? `${activeRoute.name} · ${activePlate || 'Sin placa'}${activeStatus ? ` · ${routeStatus(activeStatus)}` : ''} · ${reports.length} reporte(s)`
              : service === 'general'
                ? `Camión recolector · Sin rutas registradas · ${reports.length} reporte(s)`
                : `${reports.length} reporte(s) · Rutas y camiones del distrito`}
          </Text>
        </View>
        <AppButton compact variant="secondary" title={showRoutes ? 'Ocultar rutas' : 'Mostrar rutas'}
          onPress={() => setShowRoutes((value) => !value)} />
      </View>
    </View>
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

  tool: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...cardShadow },
  toolIcon: { color: UI.primaryDark, fontSize: 23, lineHeight: 28, fontWeight: '800' },

  pickerPanel: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 8, gap: 8, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  serviceRow: { flexDirection: 'row', gap: 6 },
  serviceOption: { flex: 1, minHeight: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border },
  serviceOptionActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  serviceText: { color: UI.ink, fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  serviceTextActive: { color: '#FFFFFF' },

  routeChips: { gap: 7, paddingRight: 4 },
  routeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border },
  routeChipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  routeDot: { width: 9, height: 9, borderRadius: 5 },
  routeChipText: { color: UI.ink, fontSize: 12, lineHeight: 17, fontWeight: '800' },
  routeChipTextActive: { color: '#FFFFFF' },
  emptyRoutes: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '600', paddingHorizontal: 4, paddingVertical: 4 },
  activeSummary: { color: UI.muted, fontSize: 11.5, lineHeight: 16, fontWeight: '700', paddingHorizontal: 4 },

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bottomBar: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  bottomTitle: { color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  bottomMeta: { color: UI.muted, fontSize: 11, lineHeight: 16, fontWeight: '600' },

  pressed: { opacity: 0.85 },
});

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { LiveFleetMap } from '@/components/fleet-map';
import { fetchReports } from '@/lib/reports';
import { useRemoteData } from '@/hooks/use-remote-data';
import { cardShadow, UI } from '@/constants/theme';

/**
 * Mapa operativo a pantalla completa para administración: muestra todas las
 * rutas, camiones, reportes ciudadanos y casas empadronadas sin el panel lateral.
 */
export default function AdminLiveMapScreen() {
  const insets = useSafeAreaInsets();
  const { data: reports, refresh } = useRemoteData(fetchReports, []);
  const [mapType, setMapType] = useState<'roadmap' | 'satellite'>('roadmap');
  const [showRoutes, setShowRoutes] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => refresh(), 20000);
    return () => clearInterval(timer);
  }, [refresh]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/admin-dashboard'));

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <LiveFleetMap reports={reports} mapType={mapType} showRoutes={showRoutes}
      viewportKey="admin-vivo" recenterSignal={recenterSignal} />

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
    </View>

    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.bottomBar}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={styles.bottomTitle}>Mapa en vivo · Pillcomarca</Text>
          <Text style={styles.bottomMeta}>{reports.length} reporte(s) · Rutas y camiones del distrito</Text>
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

  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bottomBar: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  bottomTitle: { color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  bottomMeta: { color: UI.muted, fontSize: 11, lineHeight: 16, fontWeight: '600' },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

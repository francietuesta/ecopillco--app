import { type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, UI } from '@/constants/theme';

export function MapFrame({ children, height = 340, error, ready, retry, recenter }: PropsWithChildren<{
  height?: number; error: string; ready: boolean; retry: () => void; recenter: () => void;
}>) {
  return <View style={styles.card}>
    <View style={{ height, overflow: 'hidden', borderRadius: 20 }}>
      {children}
      {!ready && !error && <View pointerEvents="none" style={styles.status}><Text type="small">🗺️  Cargando mapa…</Text></View>}
      {error ? <View style={styles.failure}><Text type="small" style={{ color: UI.danger }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text type="smallBold" style={{ color: UI.primaryDark }}>Volver a cargar mapa</Text></Pressable></View> :
        <Pressable accessibilityRole="button" aria-label="Centrar mapa en Pillcomarca" accessibilityLabel="Centrar mapa en Pillcomarca" onPress={recenter} style={styles.center}><Text style={styles.centerIcon}>⌖</Text></Pressable>}
    </View>
    <View style={styles.legend}>
      <View style={styles.legendItem}><Text style={styles.legendText}>🚛 Camión</Text></View>
      <View style={styles.legendItem}><Text style={styles.legendText}>🔴 Punto crítico</Text></View>
      <View style={styles.legendItem}><Text style={styles.legendText}>🏠 Casa de segregación</Text></View>
      <View style={styles.legendItem}><Text style={styles.legendText}>♻️ Punto de acopio</Text></View>
      <View style={styles.legendItem}><Text style={styles.legendText}>┄ Geocerca</Text></View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: UI.surface, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: UI.border, padding: 6, ...cardShadow },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 6, paddingTop: 10, paddingBottom: 4 },
  legendItem: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  legendText: { fontSize: 10, lineHeight: 15, color: UI.muted, fontWeight: '700' },
  status: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: UI.surface, padding: 12, borderRadius: 14, ...cardShadow },
  center: { position: 'absolute', right: 12, top: 12, width: 44, height: 44, backgroundColor: UI.surface, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...cardShadow },
  centerIcon: { fontSize: 21, lineHeight: 26, color: UI.primaryDark, fontWeight: '800' },
  failure: { position: 'absolute', left: 12, right: 12, bottom: 30, padding: 14, backgroundColor: UI.surface, borderRadius: 16, gap: 8, ...cardShadow },
  retry: { backgroundColor: UI.tint, minHeight: 44, borderRadius: 12, padding: 10, alignItems: 'center', justifyContent: 'center' },
});

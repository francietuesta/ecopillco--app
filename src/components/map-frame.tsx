import { type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { UI } from '@/constants/theme';

export function MapFrame({ children, height = 340, error, ready, retry, recenter }: PropsWithChildren<{
  height?: number; error: string; ready: boolean; retry: () => void; recenter: () => void;
}>) {
  return <View style={styles.card}>
    <View style={{ height, overflow: 'hidden', borderRadius: 16 }}>
      {children}
      {!ready && !error && <View pointerEvents="none" style={styles.status}><Text type="small">Cargando mapa…</Text></View>}
      {error ? <View style={styles.failure}><Text type="small" style={{ color: UI.danger }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text type="smallBold">Volver a cargar mapa</Text></Pressable></View> :
        <Pressable accessibilityRole="button" aria-label="Centrar mapa en Pillcomarca" accessibilityLabel="Centrar mapa en Pillcomarca" onPress={recenter} style={styles.center}><Text style={{ fontSize: 23 }}>⌖</Text></Pressable>}
    </View>
    <View style={styles.legend}><Text style={styles.legendText}>🚛 Camión simulado</Text><Text style={styles.legendText}>🔴 Punto crítico</Text><Text style={styles.legendText}>♻ Reciclaje</Text><Text style={styles.legendText}>┄ Geocerca</Text></View>
  </View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: UI.surface, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 12 }, legendText: { fontSize: 11, lineHeight: 17, color: UI.muted },
  status: { position: 'absolute', top: 12, left: 50, right: 12, backgroundColor: UI.surface, padding: 10, borderRadius: 10 },
  center: { position: 'absolute', right: 12, top: 12, width: 42, height: 42, backgroundColor: UI.surface, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  failure: { position: 'absolute', left: 12, right: 12, bottom: 30, padding: 14, backgroundColor: UI.surface, borderRadius: 14, gap: 8 },
  retry: { backgroundColor: UI.tint, minHeight: 44, borderRadius: 10, padding: 10, alignItems: 'center', justifyContent: 'center' },
});

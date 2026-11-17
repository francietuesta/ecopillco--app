import { Platform, StyleSheet, View } from 'react-native';
import SafeMap, { Marker, Polyline } from '@/components/safe-map';
import { ThemedText as Text } from '@/components/themed-text';
import { UI } from '@/constants/theme';

export type Coordinate = { latitude: number; longitude: number };
export const PILLCO = { latitude: -9.9306, longitude: -76.2422 };
export function CollectionMap({ points = [], markers = [], onLongPress }: {
  points?: Coordinate[]; markers?: { id: string; coordinate: Coordinate; title: string }[];
  onLongPress?: (coordinate: Coordinate) => void;
}) {
  const fallback = <View style={styles.sketch} accessibilityLabel="Ilustración de calles de Pillcomarca, no es un mapa en vivo">
    {[20, 70, 120, 170, 220].map((top) => <View key={top} style={[styles.street, { top }]} />)}
    {[35, 115, 195, 275, 355].map((left) => <View key={left} style={[styles.verticalStreet, { left }]} />)}
    <View style={styles.park}><Text style={{ color: UI.primary, fontSize: 12 }}>Área verde</Text></View>
    <View style={styles.pin}><Text style={{ color: '#FFFFFF', fontSize: 25 }}>⌂</Text></View>
    <View style={styles.legend}><Text type="smallBold">Pillcomarca</Text><Text type="small" themeColor="textSecondary">Vista ilustrativa · mapa GPS en la app móvil</Text></View>
  </View>;
  return <View style={styles.container}>{Platform.OS === 'web' ? fallback :
    <SafeMap style={{ flex: 1 }} initialRegion={{ ...PILLCO, latitudeDelta: 0.025, longitudeDelta: 0.025 }}
      fallback={fallback} onLongPress={onLongPress ? (e: { nativeEvent: { coordinate: Coordinate } }) => onLongPress(e.nativeEvent.coordinate) : undefined}>
      {points.length > 1 && <Polyline coordinates={points} strokeColor={UI.primary} strokeWidth={5} />}
      {markers.map((m) => <Marker key={m.id} coordinate={m.coordinate} title={m.title} pinColor={UI.primary} />)}
    </SafeMap>}
  </View>;
}
const styles = StyleSheet.create({
  container: { height: 260, borderRadius: 20, overflow: 'hidden', backgroundColor: '#E7EDE9' },
  sketch: { flex: 1, overflow: 'hidden', backgroundColor: '#E7EDE9' },
  street: { position: 'absolute', left: -50, right: -50, height: 14, backgroundColor: '#FFFFFF', transform: [{ rotate: '-14deg' }] },
  verticalStreet: { position: 'absolute', top: -50, bottom: -50, width: 12, backgroundColor: '#FFFFFF', transform: [{ rotate: '-14deg' }] },
  park: { position: 'absolute', top: 35, left: 40, width: 100, height: 65, borderRadius: 18, backgroundColor: '#BBE5CE', justifyContent: 'center', alignItems: 'center', transform: [{ rotate: '-14deg' }] },
  pin: { position: 'absolute', left: '56%', top: 65, width: 48, height: 48, borderRadius: 24, borderBottomLeftRadius: 4, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  legend: { position: 'absolute', bottom: 12, left: 12, right: 12, padding: 12, backgroundColor: '#FFFFFF', borderRadius: 14 },
});

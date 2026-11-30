import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { CollectionMap } from '@/components/collection-map';
import { AppButton, Badge } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { distanceMeters, type Coordinate } from '@/lib/georeferencing';
import type { MapDrawMode } from '@/lib/map-scene';

const MODES: { id: MapDrawMode; label: string; icon: string; hint: string }[] = [
  { id: 'click', label: 'Clic a clic', icon: '📍', hint: 'Toca cada vértice del polígono. Necesitas al menos 3.' },
  { id: 'freehand', label: 'Mano alzada', icon: '✍️', hint: 'Dibuja el contorno con el dedo o el mouse.' },
  { id: 'edit', label: 'Editar vértices', icon: '✏️', hint: 'Arrastra los puntos blancos para corregir el polígono.' },
  { id: 'pan', label: 'Mover mapa', icon: '🖐', hint: 'Desplaza el mapa sin agregar puntos.' },
];

function perimeter(points: Coordinate[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    total += distanceMeters(points[index], points[(index + 1) % points.length]);
  }
  return total;
}

/** Editor de geocerca: dibuja el polígono permitido de una ruta. */
export function GeofenceDrawPanel({ initial, color, onCancel, onDone }: {
  initial: Coordinate[];
  color: string;
  onCancel: () => void;
  onDone: (points: Coordinate[]) => void;
}) {
  const [points, setPoints] = useState<Coordinate[]>(initial);
  const [mode, setMode] = useState<MapDrawMode>('click');
  const [fitSignal, setFitSignal] = useState(0);
  const hint = MODES.find((item) => item.id === mode)?.hint || '';

  const apply = (next: Coordinate[], action: 'append' | 'free' | 'set') => {
    if (action === 'set') { setPoints(next); return; }
    setPoints((current) => [...current, ...next]);
  };

  return <View style={styles.wrap}>
    <View style={styles.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="blue" dot>Geocerca</Badge>
        <Text type="subtitle">Dibuja el polígono permitido</Text>
        <Text type="small" themeColor="textSecondary">{hint}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar editor de geocerca"
        onPress={onCancel} style={styles.close}>
        <Text style={styles.closeText}>✕</Text>
      </Pressable>
    </View>

    <View style={styles.modes}>
      {MODES.map((item) => {
        const on = mode === item.id;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: on }}
          onPress={() => setMode(item.id)}
          style={({ pressed }) => [styles.mode, on && styles.modeOn, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.modeText, on && styles.modeTextOn]}>{item.icon} {item.label}</Text>
        </Pressable>;
      })}
    </View>

    <View style={styles.mapWrap}>
      <CollectionMap chrome="full" viewportKey="editor-geocerca"
        draw={{ points, mode, color, fitSignal, onChange: apply }} />
    </View>

    <View style={styles.tools}>
      <AppButton compact variant="secondary" title="Deshacer" disabled={!points.length}
        onPress={() => setPoints((current) => current.slice(0, -1))} />
      <AppButton compact variant="danger" title="Limpiar" disabled={!points.length}
        onPress={() => setPoints([])} />
      <AppButton compact variant="secondary" title="Centrar" onPress={() => setFitSignal((value) => value + 1)} />
    </View>

    <View style={styles.stats}>
      <Badge tone={points.length >= 3 ? 'green' : 'amber'}>{points.length} vértice(s)</Badge>
      <Badge tone="gray">Perímetro: {Math.round(perimeter(points))} m</Badge>
      {points.length < 3 ? <Text type="small" themeColor="textSecondary">Faltan {3 - points.length} punto(s).</Text> : null}
    </View>

    <View style={styles.actions}>
      <AppButton variant="secondary" title="Cancelar" onPress={onCancel} />
      <AppButton title="Guardar geocerca" icon="✓" disabled={points.length < 3} onPress={() => onDone(points)} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 14, gap: 10, backgroundColor: UI.background },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: UI.muted },
  modes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mode: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  modeOn: { backgroundColor: UI.primary, borderColor: UI.primary },
  modeText: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: UI.muted },
  modeTextOn: { color: '#FFFFFF' },
  mapWrap: { flex: 1, minHeight: 280, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  stats: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  actions: { gap: 8 },
});

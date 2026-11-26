import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { routeLength, type Coordinate } from '@/lib/georeferencing';
import type { MapDrawMode } from '@/lib/map-scene';
import { formatDistance } from '@/lib/route-geometry';

const MODES: { id: MapDrawMode; label: string; icon: string; hint: string }[] = [
  { id: 'click', label: 'Clic a clic', icon: '✏️', hint: 'Toca el mapa para marcar el inicio y cada vértice del recorrido.' },
  { id: 'freehand', label: 'Mano alzada', icon: '✍️', hint: 'Arrastra el mouse o el dedo sobre las calles para dibujar el trazo.' },
  { id: 'edit', label: 'Editar vértices', icon: '↔️', hint: 'Arrastra los puntos blancos para corregir el recorrido.' },
  { id: 'pan', label: 'Mover mapa', icon: '🖐️', hint: 'Arrastra el mapa para moverte de zona sin agregar puntos.' },
];

/**
 * Editor del trazo de una ruta sobre el mapa compartido.
 * Toda la geometría vive aquí; el mapa solo dibuja y reporta cambios.
 */
export function RouteDrawPanel({ initial, color, onCancel, onDone }: {
  initial: Coordinate[];
  color: string;
  onCancel: () => void;
  onDone: (points: Coordinate[]) => void;
}) {
  const [points, setPoints] = useState<Coordinate[]>(initial);
  const [mode, setMode] = useState<MapDrawMode>('click');
  const [fitSignal, setFitSignal] = useState(0);
  const total = routeLength(points);
  const hint = MODES.find((item) => item.id === mode)?.hint || '';
  const start = points[0];
  const end = points[points.length - 1];

  const apply = (next: Coordinate[], action: 'append' | 'free' | 'set') => {
    if (action === 'set') { setPoints(next); return; }
    setPoints((current) => [...current, ...next]);
  };

  return <View style={styles.wrap}>
    <View style={styles.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="blue" dot>Trazo interactivo</Badge>
        <Text type="subtitle">Dibuja el recorrido</Text>
        <Text type="small" themeColor="textSecondary">{hint}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el editor de trazo"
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
      <CollectionMap chrome="full" viewportKey="editor-trazo"
        draw={{ points, mode, color, fitSignal, onChange: apply }} />
    </View>

    <View style={styles.tools}>
      <AppButton compact variant="secondary" icon="↩" title="Deshacer" disabled={!points.length}
        onPress={() => setPoints((current) => current.slice(0, -1))} />
      <AppButton compact variant="danger" icon="🗑" title="Limpiar" disabled={!points.length}
        onPress={() => setPoints([])} />
      <AppButton compact variant="secondary" icon="⌖" title="Centrar" onPress={() => setFitSignal((value) => value + 1)} />
    </View>

    <View style={styles.stats}>
      <Badge tone="gray">{points.length} punto(s)</Badge>
      <Badge tone="green">📏 {formatDistance(total)}</Badge>
      {start && end ? <Text type="small" themeColor="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }}>
        Inicio {start.latitude.toFixed(5)}, {start.longitude.toFixed(5)} · Fin {end.latitude.toFixed(5)}, {end.longitude.toFixed(5)}
      </Text> : <Text type="small" themeColor="textSecondary">Marca el punto de inicio en el mapa.</Text>}
    </View>

    <View style={styles.actions}>
      <AppButton variant="secondary" title="Cancelar" onPress={onCancel} />
      <AppButton title="Usar este trazo" icon="✓" disabled={points.length < 2} onPress={() => onDone(points)} />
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
  mapWrap: { flex: 1, minHeight: 260, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  stats: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  actions: { gap: 8 },
});

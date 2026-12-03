import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Notice } from '@/components/ui/app-ui';
import { CollectionMap } from '@/components/collection-map';
import { cardShadow, UI } from '@/constants/theme';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';

type LocationPickerProps = {
  visible: boolean;
  /** Punto que ya estaba elegido antes de abrir el selector. */
  value: Coordinate | null;
  /** Domicilio guardado; solo sirve para centrar el mapa si aún no hay punto. */
  home?: Coordinate | null;
  onClose: () => void;
  onConfirm: (coordinate: Coordinate) => void;
};

/**
 * Selector a pantalla completa: el vecino toca cualquier lugar del mapa para
 * clavar el chinche donde quiere que el camión recoja sus residuos, aunque no
 * se encuentre físicamente en ese punto.
 *
 * El mapa se muestra limpio a propósito: sin rutas, camiones ni otros puntos,
 * para que el ciudadano vea con claridad dónde está colocando su ubicación.
 */
export function LocationPicker({ visible, value, home, onClose, onConfirm }: LocationPickerProps) {
  const insets = useSafeAreaInsets();
  const initialFocus = isCoordinate(value) ? value : isCoordinate(home) ? home : null;
  const [point, setPoint] = useState<Coordinate | null>(isCoordinate(value) ? value : null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [focusCoordinate, setFocusCoordinate] = useState<Coordinate | null>(initialFocus);
  const [focusSignal, setFocusSignal] = useState(initialFocus ? 1 : 0);

  const locate = async () => {
    setLocating(true); setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Permite el acceso a tu ubicación o marca el punto tocando el mapa.');
      }
      const coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
      const next = { latitude: coords.latitude, longitude: coords.longitude };
      setPoint(next);
      setFocusCoordinate(next);
      setFocusSignal((n) => n + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos obtener tu ubicación. Marca el punto tocando el mapa.');
    } finally { setLocating(false); }
  };

  const confirm = () => {
    if (!point || !isCoordinate(point)) {
      setError('Toca el mapa para marcar el punto de recolección.');
      return;
    }
    onConfirm(point);
  };

  return <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
    <View style={styles.screen}>
      <CollectionMap
        chrome="full"
        mapType="roadmap"
        selected={point}
        onSelect={(next) => { setPoint(next); setError(''); }}
        viewportKey="elegir-punto"
        focusCoordinate={focusCoordinate}
        focusSignal={focusSignal}
        chromeBottomInset={180 + insets.bottom}
      />

      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector de punto" hitSlop={8}
          onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Text style={styles.closeIcon}>✕</Text>
        </Pressable>
        <View style={styles.titlePill}>
          <Text style={styles.titleText}>Marca tu punto de recolección</Text>
        </View>
      </View>

      <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.card}>
          <View style={styles.pointRow}>
            <Text style={styles.pointIcon}>📌</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text type="smallBold">{point && isCoordinate(point) ? 'Punto marcado en el mapa' : 'Aún no marcas tu punto'}</Text>
              <Text type="small" themeColor="textSecondary">
                {point && isCoordinate(point)
                  ? `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`
                  : 'Toca el lugar exacto en el mapa, aunque no estés ahí.'}
              </Text>
            </View>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <AppButton icon="📍" title={locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'}
            variant="secondary" loading={locating} onPress={() => void locate()} />
          <AppButton icon="✓" title="Usar este punto" disabled={!point || !isCoordinate(point)} onPress={confirm} />
          <AppButton title="Cancelar" variant="outline" onPress={onClose} />
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#E9EFF7' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  close: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...cardShadow },
  closeIcon: { color: UI.ink, fontSize: 20, lineHeight: 26, fontWeight: '800' },
  titlePill: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  titleText: { color: UI.ink, fontSize: 13, lineHeight: 18, fontWeight: '800' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  card: { backgroundColor: UI.surface, borderRadius: 20, borderWidth: 1, borderColor: UI.border, padding: 12, gap: 8, ...cardShadow },
  pointRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  pointIcon: { fontSize: 20, lineHeight: 26 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

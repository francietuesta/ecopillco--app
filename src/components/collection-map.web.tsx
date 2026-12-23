import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MapFrame } from '@/components/map-frame';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, UI } from '@/constants/theme';
import { isCoordinate } from '@/lib/georeferencing';
import { WEB_MAP_DOCUMENT } from '@/lib/map-document';
import { mapScene, readMapMessage, type CollectionMapProps } from '@/lib/map-scene';
export { PILLCO, type Coordinate } from '@/lib/georeferencing';

export function CollectionMap(props: CollectionMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const sent = useRef({ ready: false, core: '', markers: '', vehicles: '', center: 0, recenter: 0 });
  const callback = useRef(props.onSelect || props.onLongPress);
  useEffect(() => { callback.current = props.onSelect || props.onLongPress; }, [props.onSelect, props.onLongPress]);
  const drawCallback = useRef(props.draw?.onChange);
  useEffect(() => { drawCallback.current = props.draw?.onChange; }, [props.draw?.onChange]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      // El iframe comparte origen con el panel (sandbox con allow-same-origin):
      // validamos origen y ventana emisora antes de aceptar el mensaje.
      if (event.origin !== window.location.origin) return;
      if (event.source !== frame.current?.contentWindow) return;
      const message = readMapMessage(event.data);
      if (message?.type === 'ready') { setReady(true); setError(''); }
      if (message?.type === 'error') setError('No se pudo descargar el mapa. Comprueba tu conexión.');
      if (message?.type === 'select' && message.coordinate) callback.current?.(message.coordinate);
      if (message?.type === 'draw') drawCallback.current?.(message.points, message.action);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const coreJson = useMemo(() => JSON.stringify(mapScene({
    routes: props.routes,
    selected: props.selected,
    onSelect: props.onSelect,
    onLongPress: props.onLongPress,
    draw: props.draw,
    viewportKey: props.viewportKey,
    mapType: props.mapType,
    chrome: props.chrome,
    chromeBottomInset: props.chromeBottomInset,
    showGeofence: props.showGeofence,
    vehicles: [],
    markers: [],
  })), [
    props.routes, props.selected, props.onSelect, props.onLongPress, props.draw,
    props.viewportKey, props.mapType, props.chrome, props.chromeBottomInset, props.showGeofence,
  ]);
  const markersJson = useMemo(() => JSON.stringify((props.markers ?? [])
    .filter((marker) => isCoordinate(marker.coordinate))
    .map((marker) => ({ ...marker, kind: marker.kind || 'report' }))), [props.markers]);
  const vehiclesJson = useMemo(() => JSON.stringify((props.vehicles ?? [])
    .filter((vehicle) => isCoordinate(vehicle.coordinate))), [props.vehicles]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setError('No pudimos cargar el mapa. Revisa tu conexión y vuelve a intentarlo.'), 18000);
    return () => clearTimeout(timer);
  }, [attempt, ready]);
  const [centerVersion, setCenterVersion] = useState(0);
  const recenterVersion = props.recenterSignal || 0;
  // La escena estática se envía una sola vez; cada segundo solo viajan los
  // vehículos con un mensaje pequeño, sin reenviar rutas ni marcadores.
  useEffect(() => {
    if (!ready) {
      sent.current = { ready: false, core: '', markers: '', vehicles: '', center: 0, recenter: 0 };
      return;
    }
    const last = sent.current;
    const markersChanged = markersJson !== last.markers;
    const coreChanged = !last.ready || coreJson !== last.core;
    const viewChanged = centerVersion !== last.center || recenterVersion !== last.recenter;
    if (!coreChanged && !markersChanged && !viewChanged) {
      if (vehiclesJson !== last.vehicles) {
        frame.current?.contentWindow?.postMessage({
          channel: 'ecopillco-map', type: 'vehicles', vehicles: JSON.parse(vehiclesJson),
        }, window.location.origin);
        sent.current = { ...last, vehicles: vehiclesJson };
      }
      return;
    }
    const scene: Record<string, unknown> = JSON.parse(coreJson);
    scene.vehicles = JSON.parse(vehiclesJson);
    if (markersChanged) scene.markers = JSON.parse(markersJson);
    else delete scene.markers;
    scene.viewportKey = `${String(scene.viewportKey || '')}:${centerVersion}:${recenterVersion}`;
    frame.current?.contentWindow?.postMessage({ channel: 'ecopillco-map', type: 'scene', scene }, window.location.origin);
    sent.current = {
      ready: true, core: coreJson,
      markers: markersChanged ? markersJson : last.markers,
      vehicles: vehiclesJson, center: centerVersion, recenter: recenterVersion,
    };
  }, [centerVersion, coreJson, markersJson, recenterVersion, ready, vehiclesJson]);
  useEffect(() => {
    const target = props.focusCoordinate;
    if (!ready || !props.focusSignal || !target) return;
    frame.current?.contentWindow?.postMessage({ channel: 'ecopillco-map', type: 'focus', latitude: target.latitude, longitude: target.longitude }, window.location.origin);
  }, [props.focusSignal, props.focusCoordinate, ready]);
  const retry = () => {
    sent.current = { ready: false, core: '', markers: '', vehicles: '', center: 0, recenter: 0 };
    setReady(false); setError(''); setAttempt((n) => n + 1);
  };
  const map = <iframe key={attempt} ref={frame} srcDoc={WEB_MAP_DOCUMENT} title="Mapa interactivo de Pillcomarca"
    sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="strict-origin-when-cross-origin" loading="eager"
    style={{ width: '100%', height: '100%', border: 0, display: 'block' }} />;
  if (props.chrome === 'full') {
    return <View style={styles.full}>
      {map}
      {!ready && !error ? <View pointerEvents="none" style={styles.status}><Text type="small">🗺️  Cargando mapa…</Text></View> : null}
      {error ? <View style={styles.failure}>
        <Text type="small" style={{ color: UI.danger }}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text type="smallBold" style={{ color: UI.primaryDark }}>Volver a cargar mapa</Text>
        </Pressable>
      </View> : null}
    </View>;
  }
  return <MapFrame height={props.height} ready={ready} error={error} retry={retry}
    showSegregation={props.showSegregationLegend ?? true}
    recenter={() => setCenterVersion((v) => v + 1)}>
    {map}
  </MapFrame>;
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#E9EFF7' },
  status: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: UI.surface, padding: 12, borderRadius: 14, ...cardShadow },
  failure: { position: 'absolute', left: 12, right: 12, bottom: 30, padding: 14, backgroundColor: UI.surface, borderRadius: 16, gap: 8, ...cardShadow },
  retry: { backgroundColor: UI.tint, minHeight: 44, borderRadius: 12, padding: 10, alignItems: 'center', justifyContent: 'center' },
});

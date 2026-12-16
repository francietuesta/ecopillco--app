import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { MapFrame } from '@/components/map-frame';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, UI } from '@/constants/theme';
import { isCoordinate } from '@/lib/georeferencing';
import { MAP_DOCUMENT } from '@/lib/map-document';
import { mapScene, readMapMessage, type CollectionMapProps } from '@/lib/map-scene';
export { PILLCO, type Coordinate } from '@/lib/georeferencing';

const SOURCE = { html: MAP_DOCUMENT, baseUrl: 'https://ecopillco.com' };
export function CollectionMap(props: CollectionMapProps) {
  // Explicit generic avoids WebViewProps & undefined becoming never in TS 6.
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const lastSentMarkers = useRef('');
  // Los marcadores (casas del padrón, puntos críticos) casi no cambian; solo se
  // serializan cuando cambia su firma. Cada segundo únicamente viajan los camiones.
  const markersSignature = useMemo(() => JSON.stringify(props.markers ?? []), [props.markers]);
  useEffect(() => {
    if (!ready) return;
    const payload = { ...mapScene({ ...props, markers: [] }) } as unknown as Record<string, unknown>;
    if (markersSignature === lastSentMarkers.current) {
      delete payload.markers;
    } else {
      payload.markers = (props.markers ?? [])
        .filter((marker) => isCoordinate(marker.coordinate))
        .map((marker) => ({ ...marker, kind: marker.kind || 'report' }));
      lastSentMarkers.current = markersSignature;
    }
    const payloadScene = JSON.stringify(payload).replace(/</g, '\\u003c');
    web.current?.injectJavaScript(`window.ecopillcoRender && window.ecopillcoRender(${payloadScene}); true;`);
  }, [markersSignature, props, ready]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setError('No pudimos cargar el mapa. Revisa tu conexión y vuelve a intentarlo.'), 18000);
    return () => clearTimeout(timer);
  }, [attempt, ready]);
  useEffect(() => {
    if (!ready || !props.recenterSignal) return;
    web.current?.injectJavaScript('window.ecopillcoRecenter && window.ecopillcoRecenter(); true;');
  }, [props.recenterSignal, ready]);
  useEffect(() => {
    const target = props.focusCoordinate;
    if (!ready || !props.focusSignal || !target) return;
    web.current?.injectJavaScript(`window.ecopillcoFocus && window.ecopillcoFocus(${target.latitude}, ${target.longitude}); true;`);
  }, [props.focusSignal, props.focusCoordinate, ready]);
  const retry = () => { lastSentMarkers.current = ''; setReady(false); setError(''); setAttempt((n) => n + 1); };
  const map = <WebView<object> key={attempt} ref={web} source={SOURCE} style={{ flex: 1, backgroundColor: '#E9EFF7' }}
    originWhitelist={['*']} javaScriptEnabled scrollEnabled={false} mixedContentMode="never"
    onShouldStartLoadWithRequest={(request) => request.url === 'about:blank' || request.url === SOURCE.baseUrl || request.url === `${SOURCE.baseUrl}/`}
    onError={() => setError('No se pudo cargar el mapa. Inténtalo de nuevo.')}
    onMessage={({ nativeEvent }) => {
      const message = readMapMessage(nativeEvent.data);
      if (message?.type === 'ready') { setReady(true); setError(''); }
      if (message?.type === 'error') setError('No se pudo descargar el mapa. Comprueba tu conexión.');
      if (message?.type === 'select' && message.coordinate) (props.onSelect || props.onLongPress)?.(message.coordinate);
      if (message?.type === 'draw') props.draw?.onChange(message.points, message.action);
    }} />;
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
    recenter={() => web.current?.injectJavaScript('window.ecopillcoRecenter && window.ecopillcoRecenter(); true;')}>
    {map}
  </MapFrame>;
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#E9EFF7' },
  status: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: UI.surface, padding: 12, borderRadius: 14, ...cardShadow },
  failure: { position: 'absolute', left: 12, right: 12, bottom: 30, padding: 14, backgroundColor: UI.surface, borderRadius: 16, gap: 8, ...cardShadow },
  retry: { backgroundColor: UI.tint, minHeight: 44, borderRadius: 12, padding: 10, alignItems: 'center', justifyContent: 'center' },
});

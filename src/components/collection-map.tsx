import { useEffect, useRef, useState } from 'react';
import { WebView } from 'react-native-webview';
import { MapFrame } from '@/components/map-frame';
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
  const scene = JSON.stringify(mapScene(props)).replace(/</g, '\\u003c');
  useEffect(() => { if (ready) web.current?.injectJavaScript(`window.ecopillcoRender && window.ecopillcoRender(${scene}); true;`); }, [scene, ready]);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setError('No pudimos cargar el mapa. Revisa tu conexión y vuelve a intentarlo.'), 18000);
    return () => clearTimeout(timer);
  }, [attempt, ready]);
  return <MapFrame height={props.height} ready={ready} error={error}
    retry={() => { setReady(false); setError(''); setAttempt((n) => n + 1); }}
    recenter={() => web.current?.injectJavaScript('window.ecopillcoRecenter && window.ecopillcoRecenter(); true;')}>
    <WebView<object> key={attempt} ref={web} source={SOURCE} style={{ flex: 1, backgroundColor: '#E8EEEB' }}
      originWhitelist={['*']} javaScriptEnabled scrollEnabled={false} mixedContentMode="never"
      onShouldStartLoadWithRequest={(request) => request.url === 'about:blank' || request.url === SOURCE.baseUrl || request.url === `${SOURCE.baseUrl}/`}
      onError={() => setError('No se pudo cargar el mapa. Inténtalo de nuevo.')}
      onMessage={({ nativeEvent }) => {
        const message = readMapMessage(nativeEvent.data);
        if (message?.type === 'ready') { setReady(true); setError(''); }
        if (message?.type === 'error') setError('No se pudo descargar el mapa. Comprueba tu conexión.');
        if (message?.type === 'select' && message.coordinate) (props.onSelect || props.onLongPress)?.(message.coordinate);
      }} />
  </MapFrame>;
}

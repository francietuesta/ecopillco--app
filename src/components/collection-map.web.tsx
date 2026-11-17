import { useEffect, useRef, useState } from 'react';
import { MapFrame } from '@/components/map-frame';
import { MAP_DOCUMENT } from '@/lib/map-document';
import { mapScene, readMapMessage, type CollectionMapProps } from '@/lib/map-scene';
export { PILLCO, type Coordinate } from '@/lib/georeferencing';

export function CollectionMap(props: CollectionMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const callback = useRef(props.onSelect || props.onLongPress);
  useEffect(() => { callback.current = props.onSelect || props.onLongPress; }, [props.onSelect, props.onLongPress]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const message = readMapMessage(event.data);
      if (message?.type === 'ready') { setReady(true); setError(''); }
      if (message?.type === 'error') setError('No se pudo descargar el mapa. Comprueba tu conexión.');
      if (message?.type === 'select' && message.coordinate) callback.current?.(message.coordinate);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);
  const scene = JSON.stringify(mapScene(props));
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setError('No pudimos cargar el mapa. Revisa tu conexión y vuelve a intentarlo.'), 18000);
    return () => clearTimeout(timer);
  }, [attempt, ready]);
  const [centerVersion, setCenterVersion] = useState(0);
  // A viewport key change recenters without reloading the document or its tiles.
  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage({ channel: 'ecopillco-map', type: 'scene', scene: { ...JSON.parse(scene), viewportKey: `${JSON.parse(scene).viewportKey}:${centerVersion}` } }, '*');
  }, [centerVersion, ready, scene]);
  return <MapFrame height={props.height} ready={ready} error={error}
    retry={() => { setReady(false); setError(''); setAttempt((n) => n + 1); }} recenter={() => setCenterVersion((v) => v + 1)}>
    <iframe key={attempt} ref={frame} srcDoc={MAP_DOCUMENT} title="Mapa interactivo de Pillcomarca"
      sandbox="allow-scripts allow-popups" referrerPolicy="strict-origin-when-cross-origin"
      style={{ width: '100%', height: '100%', border: 0, display: 'block' }} />
  </MapFrame>;
}

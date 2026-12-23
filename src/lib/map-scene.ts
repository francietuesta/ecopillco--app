import { isCoordinate, mapTiles, type Coordinate, type DemoRoute, type MapPoint, type MapTiles, type VehicleStatus } from '@/lib/georeferencing';

export type MapVehicle = { id: string; routeId: string; title: string; coordinate: Coordinate; color: string; outside: boolean; status: VehicleStatus };
/** Street map or aerial imagery for the same renderer. */
export type MapType = 'roadmap' | 'satellite';
/**
 * Modo del editor de trazos: clic a clic, mano alzada o arrastre de vértices.
 * La geometría vive en React Native; el mapa solo la dibuja y reporta cambios.
 */
export type MapDrawMode = 'click' | 'freehand' | 'edit' | 'pan';
export type MapDrawConfig = {
  points: Coordinate[];
  mode: MapDrawMode;
  color?: string;
  /** Bump para encuadrar el mapa sobre el trazo. */
  fitSignal?: number;
  onChange: (points: Coordinate[], action: 'append' | 'free' | 'set') => void;
};
export type CollectionMapProps = {
  routes?: DemoRoute[]; vehicles?: MapVehicle[];
  markers?: (Omit<MapPoint, 'kind'> & { kind?: MapPoint['kind'] })[];
  selected?: Coordinate | null; onSelect?: (coordinate: Coordinate) => void;
  onLongPress?: (coordinate: Coordinate) => void;
  /** Trazo interactivo del administrador; desactiva la selección de puntos. */
  draw?: MapDrawConfig;
  viewportKey?: string; height?: number;
  /** Base cartography style; defaults to the street map. */
  mapType?: MapType;
  /** `card` keeps the framed map used inside screens; `full` fills the whole container (live map). */
  chrome?: 'card' | 'full';
  /** Space (px) reserved at the bottom for overlay cards, so the map attribution stays visible. */
  chromeBottomInset?: number;
  /** Bump to re-fit the viewport to the scene. */
  recenterSignal?: number;
  /** Bump together with a coordinate to pan the map to that point. */
  focusSignal?: number;
  focusCoordinate?: Coordinate | null;
  /** Draw the dashed geofence around routes (only needed by the admin editor). */
  showGeofence?: boolean;
  /** Show the "Casa de segregación" item in the map legend (hidden in the citizen app). */
  showSegregationLegend?: boolean;
};
export type MapScene = {
  routes: DemoRoute[]; vehicles: MapVehicle[]; markers: MapPoint[];
  selected: Coordinate | null; selectable: boolean; viewportKey: string; mapType: MapType;
  chrome: 'card' | 'full'; chromeBottomInset: number;
  showGeofence: boolean;
  /** Trazo en edición; `null` cuando el mapa es de solo lectura. */
  edit: {
    enabled: boolean; mode: MapDrawMode; points: [number, number][];
    color: string; fitSignal: number;
  } | null;
  /** Cartografía base (proxy propio u OpenStreetMap) sin claves de API. */
  tiles: MapTiles;
};

export function mapScene(props: CollectionMapProps): MapScene {
  const drawPoints = (props.draw?.points || []).filter(isCoordinate);
  return {
    routes: props.routes || [], vehicles: (props.vehicles || []).filter((v) => isCoordinate(v.coordinate)),
    markers: (props.markers || []).filter((m) => isCoordinate(m.coordinate)).map((m) => ({ ...m, kind: m.kind || 'report' })),
    selected: isCoordinate(props.selected) ? props.selected : null,
    selectable: !!(props.onSelect || props.onLongPress) && !props.draw, viewportKey: props.viewportKey || 'pillcomarca',
    mapType: props.mapType === 'satellite' ? 'satellite' : 'roadmap',
    chrome: props.chrome === 'full' ? 'full' : 'card',
    chromeBottomInset: Math.max(0, Math.round(props.chromeBottomInset ?? 0)),
    showGeofence: !!props.showGeofence,
    edit: props.draw ? {
      enabled: true, mode: props.draw.mode,
      points: drawPoints.map((p) => [p.latitude, p.longitude]),
      color: props.draw.color || '#0F62D6',
      fitSignal: props.draw.fitSignal || 0,
    } : null,
    tiles: mapTiles(),
  };
}

export type MapMessage =
  | { type: 'ready' | 'error' | 'tiles' }
  | { type: 'select'; coordinate: Coordinate }
  | { type: 'draw'; action: 'append' | 'free' | 'set'; points: Coordinate[] };

export function readMapMessage(raw: unknown): MapMessage | null {
  let value = raw;
  if (typeof value === 'string') {
    if (value.length > 200000) return null;
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  const message = value as { channel?: string; type?: string; coordinate?: unknown; action?: unknown; points?: unknown };
  if (message.channel !== 'ecopillco-map') return null;
  if (message.type === 'select' && isCoordinate(message.coordinate)) return { type: 'select', coordinate: message.coordinate };
  if (message.type === 'draw' && Array.isArray(message.points)) {
    const points = message.points
      .map((pair) => Array.isArray(pair) && pair.length >= 2
        ? { latitude: Number(pair[0]), longitude: Number(pair[1]) }
        : null)
      .filter(isCoordinate)
      .slice(0, 4000);
    if (!points.length) return null;
    const action = message.action === 'append' || message.action === 'free' || message.action === 'set'
      ? message.action : 'set';
    return { type: 'draw', action, points };
  }
  if (message.type === 'ready' || message.type === 'error' || message.type === 'tiles') return { type: message.type };
  return null;
}

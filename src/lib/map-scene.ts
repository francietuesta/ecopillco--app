import { isCoordinate, mapTiles, type Coordinate, type DemoRoute, type MapPoint, type MapTiles, type VehicleStatus } from '@/lib/georeferencing';

export type MapVehicle = { id: string; routeId: string; title: string; coordinate: Coordinate; color: string; outside: boolean; status: VehicleStatus };
/** Street map or aerial imagery for the same renderer. */
export type MapType = 'roadmap' | 'satellite';
export type CollectionMapProps = {
  routes?: DemoRoute[]; vehicles?: MapVehicle[];
  markers?: (Omit<MapPoint, 'kind'> & { kind?: MapPoint['kind'] })[];
  selected?: Coordinate | null; onSelect?: (coordinate: Coordinate) => void;
  onLongPress?: (coordinate: Coordinate) => void;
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
};
export type MapScene = {
  routes: DemoRoute[]; vehicles: MapVehicle[]; markers: MapPoint[];
  selected: Coordinate | null; selectable: boolean; viewportKey: string; mapType: MapType;
  chrome: 'card' | 'full'; chromeBottomInset: number;
  /** Base cartography resolved from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY; sent to the renderer. */
  tiles: MapTiles;
};

export function mapScene(props: CollectionMapProps): MapScene {
  return {
    routes: props.routes || [], vehicles: (props.vehicles || []).filter((v) => isCoordinate(v.coordinate)),
    markers: (props.markers || []).filter((m) => isCoordinate(m.coordinate)).map((m) => ({ ...m, kind: m.kind || 'report' })),
    selected: isCoordinate(props.selected) ? props.selected : null,
    selectable: !!(props.onSelect || props.onLongPress), viewportKey: props.viewportKey || 'pillcomarca',
    mapType: props.mapType === 'satellite' ? 'satellite' : 'roadmap',
    chrome: props.chrome === 'full' ? 'full' : 'card',
    chromeBottomInset: Math.max(0, Math.round(props.chromeBottomInset ?? 0)),
    tiles: mapTiles(),
  };
}

export function readMapMessage(raw: unknown): { type: 'ready' | 'error' | 'tiles' | 'select'; coordinate?: Coordinate } | null {
  let value = raw;
  if (typeof value === 'string') {
    if (value.length > 4096) return null;
    try { value = JSON.parse(value); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  const message = value as { channel?: string; type?: string; coordinate?: unknown };
  if (message.channel !== 'ecopillco-map') return null;
  if (message.type === 'select' && isCoordinate(message.coordinate)) return { type: 'select', coordinate: message.coordinate };
  if (message.type === 'ready' || message.type === 'error' || message.type === 'tiles') return { type: message.type };
  return null;
}

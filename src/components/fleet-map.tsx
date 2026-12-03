import { View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { Badge, Notice } from '@/components/ui/app-ui';
import { DEMO_POINTS, DEMO_ROUTES, isCoordinate, vehicleOutside, vehiclePosition, type Coordinate, type MapPoint } from '@/lib/georeferencing';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_RECYCLING_POINTS, loadRecyclingPoints, recyclingPointCoordinate } from '@/lib/recycling-points';
import {
  DEMO_SEGREGATION_HOUSES, loadSegregationHouses, segregationCodeCoordinate, segregationCodeRoute,
  type SegregationCode,
} from '@/lib/segregation';
import { useSimulation } from '@/lib/simulation';
import type { Report } from '@/lib/models';
import type { MapType } from '@/lib/map-scene';

type FleetMapProps = {
  routeId?: string; reports?: Report[]; selected?: Coordinate | null; onSelect?: (coordinate: Coordinate) => void; home?: Coordinate | null;
  /** Marcadores adicionales (por ejemplo, la ubicación actual del ciudadano). */
  extraMarkers?: MapPoint[];
  /** Filtra las rutas por tipo de servicio. */
  service?: 'all' | 'segregacion' | 'general';
  /** Muestra en el mapa las casas empadronadas de segregación de cada ruta. */
  showSegregationHouses?: boolean;
};

/** Casas del padrón que caen dentro de las rutas visibles, con su código y titular. */
function segregationMarkers(houses: SegregationCode[], routeIds: Set<string>): MapPoint[] {
  return houses.flatMap((house) => {
    const coordinate = segregationCodeCoordinate(house);
    const routeId = segregationCodeRoute(house);
    if (!coordinate || !routeId || !routeIds.has(routeId)) return [];
    return [{
      id: `casa-${house.codigo}`,
      kind: 'segregation' as const,
      title: `${house.codigo} · ${house.titular || 'Casa empadronada'}`,
      coordinate,
    }];
  });
}

/** Rutas, camiones y marcadores de referencia que comparten el mapa embebido y el mapa en vivo. */
function useFleetScene({ routeId, reports = [], home, extraMarkers = [], service = 'all', showSegregationHouses = true }: FleetMapProps) {
  const { fleet } = useSimulation();
  const { positions, alerts, connected } = useLiveFleet();
  const { data: recyclingPoints } = useRemoteData(loadRecyclingPoints, DEMO_RECYCLING_POINTS);
  const { data: segregationHouses } = useRemoteData(loadSegregationHouses, DEMO_SEGREGATION_HOUSES);
  const routes = DEMO_ROUTES.filter((r) =>
    (!routeId || r.id === routeId) && (service === 'all' || r.service === service));
  const routeIds = new Set(routes.map((route) => route.id));
  const vehicles = fleet.filter((v) => routeIds.has(v.routeId) && (!routeId || v.routeId === routeId)).map((v) => {
    const route = DEMO_ROUTES.find((r) => r.id === v.routeId)!;
    const live = positions[v.routeId];
    const fresh = !!live && isLivePositionFresh(live);
    const stale = !!live && !fresh;
    const coordinate = live ? { latitude: live.latitude, longitude: live.longitude } : vehiclePosition(v);
    const status = live ? live.status : v.status;
    const vehicle = live && live.vehicle ? live.vehicle : route.truck;
    return {
      id: vehicle,
      routeId: route.id,
      title: `${vehicle} · ${route.name}${fresh ? ' · en vivo' : stale ? ' · sin señal' : ''}`,
      coordinate,
      outside: live ? live.outside : vehicleOutside(v),
      color: route.color,
      status,
      live: fresh,
      stale,
    };
  });
  const markers: MapPoint[] = [
    ...DEMO_POINTS.filter((point) => point.kind !== 'recycling'),
    ...recyclingPoints.filter((point) => point.activo).map((point) => ({
      id: `punto-${point.id}`,
      title: point.nombre,
      kind: 'recycling' as const,
      coordinate: recyclingPointCoordinate(point),
    })),
    ...(showSegregationHouses ? segregationMarkers(segregationHouses, routeIds) : []),
    ...extraMarkers,
    ...(home && isCoordinate(home) ? [{ id: 'mi-casa', title: 'Mi punto de recolección', kind: 'home' as const, coordinate: home }] : []),
    ...reports.filter((r) => isCoordinate({ latitude: r.lat, longitude: r.lng })).map((r) => ({ id: `report-${r.id}`, title: `${r.descripcion} · ${r.estado}`, kind: 'report' as const, coordinate: { latitude: r.lat, longitude: r.lng } })),
  ];
  const visibleAlerts = alerts.filter((alert) =>
    routeIds.has(alert.routeId) && (!routeId || alert.routeId === routeId));
  const liveCount = vehicles.filter((v) => v.live).length;
  const staleCount = vehicles.filter((v) => v.stale).length;
  return { routes, vehicles, markers, outside: vehicles.filter((v) => v.outside), alerts: visibleAlerts, connected, liveCount, staleCount };
}

export function FleetMap({ routeId, reports = [], selected, onSelect, home, extraMarkers, service = 'all', showSegregationHouses = true }: FleetMapProps) {
  const { routes, vehicles, markers, outside, alerts, connected, liveCount, staleCount } = useFleetScene({ routeId, reports, home, extraMarkers, service, showSegregationHouses });
  const simulatedOutside = alerts.length ? [] : outside;
  const houseCount = markers.filter((marker) => marker.kind === 'segregation').length;
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <Badge tone={liveCount ? 'green' : staleCount ? 'amber' : 'gray'} dot>
        {liveCount ? `${liveCount} unidad(es) en vivo` : staleCount ? `${staleCount} sin señal` : 'Simulación local'}
      </Badge>
      {connected ? <Badge tone="blue">Tiempo real conectado</Badge> : null}
      {houseCount ? <Badge tone="green" dot>{houseCount} casa(s) de segregación</Badge> : null}
    </View>
    {alerts.length > 0 ? <Notice error>
      ⚠ Alerta automática de geocerca: {alerts.map((alert) => alert.vehicle || alert.routeId).join(', ')} fuera de la ruta asignada.
    </Notice> : null}
    {simulatedOutside.length > 0 ? <Notice error>
      ⚠ Alerta de geocerca: {simulatedOutside.map((v) => v.id).join(', ')} fuera del sector asignado.
    </Notice> : null}
    <CollectionMap routes={routes} vehicles={vehicles} markers={markers} selected={selected} onSelect={onSelect}
      viewportKey={`${service}:${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} />
  </View>;
}

/**
 * Mismo mapa de flota a pantalla completa, sin tarjetas alrededor.
 * Se usa en la vista de mapa en vivo del ciudadano.
 */
export function LiveFleetMap({ routeId, reports = [], home, extraMarkers, service = 'all', showSegregationHouses = true, mapType, showRoutes = true, viewportKey, chromeBottomInset, ...rest }: FleetMapProps & {
  mapType?: MapType; showRoutes?: boolean; viewportKey?: string; chromeBottomInset?: number;
  recenterSignal?: number; focusSignal?: number; focusCoordinate?: Coordinate | null;
}) {
  const { routes, vehicles, markers, outside } = useFleetScene({ routeId, reports, home, extraMarkers, service, showSegregationHouses });
  return <CollectionMap chrome="full" mapType={mapType} chromeBottomInset={chromeBottomInset}
    routes={showRoutes ? routes : []} vehicles={vehicles}
    markers={markers} viewportKey={viewportKey || `${service}:${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} {...rest} />;
}

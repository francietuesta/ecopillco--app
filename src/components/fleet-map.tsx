import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { Badge } from '@/components/ui/app-ui';
import { DEMO_POINTS, isCoordinate, vehicleOutside, vehiclePosition, type Coordinate, type MapPoint } from '@/lib/georeferencing';
import { isLivePositionFresh, useLiveFleet } from '@/lib/fleet-live';
import { useRemoteData } from '@/hooks/use-remote-data';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { DEMO_RECYCLING_POINTS, loadRecyclingPoints, recyclingPointCoordinate } from '@/lib/recycling-points';
import {
  LOCAL_SEGREGATION_HOUSES, loadSegregationHouses, segregationCodeCoordinate,
  type SegregationCode,
} from '@/lib/segregation';
import { useSimulation } from '@/lib/simulation';
import type { Report } from '@/lib/models';
import { reportWasteLabel } from '@/lib/reports';
import { fetchDriverIncidents, supportCategory, type DriverIncident } from '@/lib/support-requests';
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

/** Casas del padrón con su código y dirección, listas para agruparse en el mapa. */
function segregationMarkers(houses: SegregationCode[]): MapPoint[] {
  return houses.flatMap((house) => {
    const coordinate = segregationCodeCoordinate(house);
    if (!coordinate) return [];
    return [{
      id: `casa-${house.codigo}`,
      kind: 'segregation' as const,
      // En el mapa público se muestra la vivienda y su dirección, no el DNI ni
      // el nombre del titular. El padrón completo queda en el panel autorizado.
      title: `${house.codigoVivienda ? `Casa ${house.codigoVivienda}` : 'Casa empadronada'} · ${house.direccion || house.sector}`,
      coordinate,
    }];
  });
}

// Referencias estables: evitan recalcular el mapa cuando el padre se re-renderiza.
const EMPTY_REPORTS: Report[] = [];
const EMPTY_MARKERS: MapPoint[] = [];
const EMPTY_DRIVER_INCIDENTS: DriverIncident[] = [];
const STATIC_MARKERS = DEMO_POINTS.filter((point) => point.kind !== 'recycling' && point.kind !== 'critical');

/** Rutas, camiones y marcadores de referencia que comparten el mapa embebido y el mapa en vivo. */
function useFleetScene({ routeId, reports = EMPTY_REPORTS, home, extraMarkers = EMPTY_MARKERS, service = 'all', showSegregationHouses = true }: FleetMapProps) {
  const { fleet } = useSimulation();
  const { positions, alerts, connected } = useLiveFleet();
  const { routes: appRoutes } = useAppRoutes();
  const { data: recyclingPoints } = useRemoteData(loadRecyclingPoints, DEMO_RECYCLING_POINTS);
  const { data: segregationHouses } = useRemoteData(loadSegregationHouses, LOCAL_SEGREGATION_HOUSES);
  const { data: driverIncidents, refresh: refreshDriverIncidents } = useRemoteData(fetchDriverIncidents, EMPTY_DRIVER_INCIDENTS);
  // Los reportes del conductor se refrescan solos mientras el mapa está abierto.
  useEffect(() => {
    const timer = setInterval(() => refreshDriverIncidents(), 20000);
    return () => clearInterval(timer);
  }, [refreshDriverIncidents]);
  const routes = useMemo(() => appRoutes.filter((r) =>
    (!routeId || r.id === routeId) && (service === 'all' || r.service === service)), [appRoutes, routeId, service]);
  const routeIds = useMemo(() => new Set(routes.map((route) => route.id)), [routes]);
  const hasRealFleet = Object.keys(positions).length > 0;
  const vehicles = useMemo(() => routes.map((route) => {
    const live = positions[route.id];
    const fresh = !!live && isLivePositionFresh(live);
    const stale = !!live && !fresh;
    const sim = fleet.find((v) => v.routeId === route.id);
    // Con datos reales en la base, no mostrar camiones simulados en rutas sin GPS.
    if (!live && hasRealFleet) return null;
    if (!live && !sim) return null;
    const coordinate = live ? { latitude: live.latitude, longitude: live.longitude } : vehiclePosition(sim!);
    const status = live ? live.status : sim!.status;
    const vehicle = live && live.vehicle ? live.vehicle : route.truck || route.id;
    return {
      id: `${route.id}:${vehicle}`,
      routeId: route.id,
      title: `${vehicle} · ${route.name}${fresh ? ' · en vivo' : stale ? ' · sin señal' : ''}`,
      coordinate,
      outside: live ? live.outside : vehicleOutside(sim!),
      color: route.color,
      status,
      live: fresh,
      stale,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null), [routes, fleet, positions, hasRealFleet]);
  const markers = useMemo<MapPoint[]>(() => {
    const driverAlerts: MapPoint[] = driverIncidents.flatMap((incident) => {
      if (incident.estado === 'atendida') return [];
      if (incident.latitud === null || incident.longitud === null) return [];
      const coordinate = { latitude: incident.latitud, longitude: incident.longitud };
      if (!isCoordinate(coordinate)) return [];
      const label = supportCategory(incident.categoria).label;
      return [{
        id: `conductor-${incident.id}`,
        kind: 'critical' as const,
        title: `Alerta del conductor · ${label}: ${incident.mensaje}`,
        coordinate,
      }];
    });
    return [
      ...STATIC_MARKERS,
      ...recyclingPoints.filter((point) => point.activo).map((point) => ({
        id: `punto-${point.id}`,
        title: point.nombre,
        kind: 'recycling' as const,
        coordinate: recyclingPointCoordinate(point),
      })),
      ...(showSegregationHouses ? segregationMarkers(segregationHouses) : []),
      ...driverAlerts,
      ...extraMarkers,
      ...(home && isCoordinate(home) ? [{ id: 'mi-casa', title: 'Mi punto de recolección', kind: 'home' as const, coordinate: home }] : []),
      // Cada reporte (ciudadano o conductor) se dibuja como punto crítico rojo.
      ...reports.filter((r) => isCoordinate({ latitude: r.lat, longitude: r.lng })).map((r) => ({
        id: `report-${r.id}`,
        title: `${r.descripcion} · ${r.estado}${r.tipo_desecho ? ` · ${reportWasteLabel(r.tipo_desecho)}` : ''}`,
        kind: 'critical' as const,
        coordinate: { latitude: r.lat, longitude: r.lng },
      })),
    ];
  }, [recyclingPoints, segregationHouses, showSegregationHouses, driverIncidents, extraMarkers, home, reports]);
  const visibleAlerts = useMemo(() => alerts.filter((alert) =>
    routeIds.has(alert.routeId) && (!routeId || alert.routeId === routeId)), [alerts, routeId, routeIds]);
  const liveCount = vehicles.filter((v) => v.live).length;
  const staleCount = vehicles.filter((v) => v.stale).length;
  const outsideVehicles = vehicles.filter((v) => v.outside);
  return { routes, vehicles, markers, outside: outsideVehicles, alerts: visibleAlerts, connected, liveCount, staleCount };
}

export const FleetMap = memo(function FleetMap({ routeId, reports, selected, onSelect, home, extraMarkers, service = 'all', showSegregationHouses = true }: FleetMapProps) {
  const { routes, vehicles, markers, outside, connected, liveCount, staleCount } = useFleetScene({ routeId, reports, home, extraMarkers, service, showSegregationHouses });
  const houseCount = markers.filter((marker) => marker.kind === 'segregation').length;
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <Badge tone={liveCount ? 'green' : staleCount ? 'amber' : 'gray'} dot>
        {liveCount ? `${liveCount} unidad(es) en vivo` : staleCount ? `${staleCount} sin señal` : 'Simulación local'}
      </Badge>
      {connected ? <Badge tone="blue">Tiempo real conectado</Badge> : null}
      {houseCount ? <Badge tone="green" dot>🏠 {houseCount} casa(s) del padrón</Badge> : null}
    </View>
    <CollectionMap routes={routes} vehicles={vehicles} markers={markers} selected={selected} onSelect={onSelect}
      showSegregationLegend={showSegregationHouses}
      viewportKey={`${service}:${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} />
  </View>;
});

/**
 * Mismo mapa de flota a pantalla completa, sin tarjetas alrededor.
 * Se usa en la vista de mapa en vivo del ciudadano.
 */
export const LiveFleetMap = memo(function LiveFleetMap({ routeId, reports, home, extraMarkers, service = 'all', showSegregationHouses = true, mapType, showRoutes = true, viewportKey, chromeBottomInset, ...rest }: FleetMapProps & {
  mapType?: MapType; showRoutes?: boolean; viewportKey?: string; chromeBottomInset?: number;
  recenterSignal?: number; focusSignal?: number; focusCoordinate?: Coordinate | null;
}) {
  const { routes, vehicles, markers, outside } = useFleetScene({ routeId, reports, home, extraMarkers, service, showSegregationHouses });
  return <CollectionMap chrome="full" mapType={mapType} chromeBottomInset={chromeBottomInset}
    routes={showRoutes ? routes : []} vehicles={vehicles}
    showSegregationLegend={showSegregationHouses}
    markers={markers} viewportKey={viewportKey || `${service}:${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} {...rest} />;
});

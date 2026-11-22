import { View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { Badge, Notice } from '@/components/ui/app-ui';
import { DEMO_POINTS, DEMO_ROUTES, isCoordinate, vehicleOutside, vehiclePosition, type Coordinate, type MapPoint } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';
import type { Report } from '@/lib/models';
import type { MapType } from '@/lib/map-scene';

type FleetMapProps = {
  routeId?: string; reports?: Report[]; selected?: Coordinate | null; onSelect?: (coordinate: Coordinate) => void; home?: Coordinate | null;
  /** Marcadores adicionales (por ejemplo, la ubicación actual del ciudadano). */
  extraMarkers?: MapPoint[];
};

/** Rutas, camiones y marcadores simulados que comparten el mapa embebido y el mapa en vivo. */
function useFleetScene({ routeId, reports = [], home, extraMarkers = [] }: FleetMapProps) {
  const { fleet } = useSimulation();
  const routes = DEMO_ROUTES.filter((r) => !routeId || r.id === routeId);
  const vehicles = fleet.filter((v) => !routeId || v.routeId === routeId).map((v) => {
    const route = DEMO_ROUTES.find((r) => r.id === v.routeId)!;
    return { id: route.truck, routeId: route.id, title: `${route.truck} · ${route.name} (simulado)`, coordinate: vehiclePosition(v), outside: vehicleOutside(v), color: route.color, status: v.status };
  });
  const markers: MapPoint[] = [
    ...DEMO_POINTS,
    ...extraMarkers,
    ...(home && isCoordinate(home) ? [{ id: 'mi-casa', title: 'Mi punto de recolección', kind: 'home' as const, coordinate: home }] : []),
    ...reports.filter((r) => isCoordinate({ latitude: r.lat, longitude: r.lng })).map((r) => ({ id: `report-${r.id}`, title: `${r.descripcion} · ${r.estado}`, kind: 'report' as const, coordinate: { latitude: r.lat, longitude: r.lng } })),
  ];
  return { routes, vehicles, markers, outside: vehicles.filter((v) => v.outside) };
}

export function FleetMap({ routeId, reports = [], selected, onSelect, home, extraMarkers }: FleetMapProps) {
  const { routes, vehicles, markers, outside } = useFleetScene({ routeId, reports, home, extraMarkers });
  return <View style={{ gap: 12 }}>
    <Badge tone="amber">Modo de pruebas · GPS simulado ×5</Badge>
    {outside.length > 0 && <Notice error>⚠ Alerta de geocerca: {outside.map((v) => v.id).join(', ')} fuera del sector asignado. Desvío simulado.</Notice>}
    <CollectionMap routes={routes} vehicles={vehicles} markers={markers} selected={selected} onSelect={onSelect}
      viewportKey={`${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} />
  </View>;
}

/**
 * Mismo mapa de flota a pantalla completa, sin tarjetas alrededor.
 * Se usa en la vista de mapa en vivo del ciudadano.
 */
export function LiveFleetMap({ routeId, reports = [], home, extraMarkers, mapType, showRoutes = true, viewportKey, chromeBottomInset, ...rest }: FleetMapProps & {
  mapType?: MapType; showRoutes?: boolean; viewportKey?: string; chromeBottomInset?: number;
  recenterSignal?: number; focusSignal?: number; focusCoordinate?: Coordinate | null;
}) {
  const { routes, vehicles, markers, outside } = useFleetScene({ routeId, reports, home, extraMarkers });
  return <CollectionMap chrome="full" mapType={mapType} chromeBottomInset={chromeBottomInset}
    routes={showRoutes ? routes : []} vehicles={vehicles}
    markers={markers} viewportKey={viewportKey || `${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} {...rest} />;
}

import { View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { Badge, Notice } from '@/components/ui/app-ui';
import { DEMO_POINTS, DEMO_ROUTES, isCoordinate, vehicleOutside, vehiclePosition, type Coordinate } from '@/lib/georeferencing';
import { useSimulation } from '@/lib/simulation';
import type { Report } from '@/lib/models';

export function FleetMap({ routeId, reports = [], selected, onSelect, home }: {
  routeId?: string; reports?: Report[]; selected?: Coordinate | null; onSelect?: (coordinate: Coordinate) => void; home?: Coordinate | null;
}) {
  const { fleet } = useSimulation();
  const routes = DEMO_ROUTES.filter((r) => !routeId || r.id === routeId);
  const vehicles = fleet.filter((v) => !routeId || v.routeId === routeId).map((v) => {
    const route = DEMO_ROUTES.find((r) => r.id === v.routeId)!;
    return { id: route.truck, routeId: route.id, title: `${route.truck} · ${route.name} (simulado)`, coordinate: vehiclePosition(v), outside: vehicleOutside(v), color: route.color, status: v.status };
  });
  const outside = vehicles.filter((v) => v.outside);
  return <View style={{ gap: 12 }}>
    <Badge tone="amber">Modo de pruebas · GPS simulado ×5</Badge>
    {outside.length > 0 && <Notice error>⚠ Alerta de geocerca: {outside.map((v) => v.id).join(', ')} fuera del sector asignado. Desvío simulado.</Notice>}
    <CollectionMap routes={routes} vehicles={vehicles} markers={[
      ...DEMO_POINTS,
      ...(home && isCoordinate(home) ? [{ id: 'mi-casa', title: 'Mi casa', kind: 'home' as const, coordinate: home }] : []),
      ...reports.filter((r) => isCoordinate({ latitude: r.lat, longitude: r.lng })).map((r) => ({ id: `report-${r.id}`, title: `${r.descripcion} · ${r.estado}`, kind: 'report' as const, coordinate: { latitude: r.lat, longitude: r.lng } })),
    ]} selected={selected} onSelect={onSelect} viewportKey={`${routeId || 'todas'}:${outside.map((v) => v.id).join(',')}`} />
  </View>;
}

import { useEffect, useMemo, useState } from 'react';
import { DEMO_ROUTES, PILLCO, type DemoRoute } from '@/lib/georeferencing';
import { activeAssignments, daysLabel, loadAssignments, type RouteAssignment } from '@/lib/route-assignments';
import { setRouteCatalog } from '@/lib/home-address';

/**
 * Lista de rutas de la app: las seis del catálogo más las rutas nuevas que el
 * administrador cree en la programación (por ejemplo `ruta-7`). Así los mapas,
 * el panel y el selector de GPS ven las rutas creadas desde el dashboard.
 */

const EXTRA_COLORS = ['#0F62D6', '#F28A1E', '#0E7490', '#7C3AED', '#16A34A', '#DC2626', '#DB2777', '#0891B2', '#65A30D', '#EA580C'];

function routeColor(routeId: string, fallback?: string): string {
  if (fallback) return fallback;
  let hash = 0;
  for (let i = 0; i < routeId.length; i += 1) hash = (hash * 31 + routeId.charCodeAt(i)) >>> 0;
  return EXTRA_COLORS[hash % EXTRA_COLORS.length];
}

function routeFromAssignment(assignment: RouteAssignment): DemoRoute {
  const base = DEMO_ROUTES.find((route) => route.id === assignment.routeId);
  const geometry = assignment.geometry.filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude));
  // Sin trazo dibujado todavía: puntos repetidos (longitud 0) para no inventar
  // un recorrido falso; los avisos omiten rutas sin trazo real.
  const points = geometry.length > 1 ? geometry : [{ ...PILLCO }, { ...PILLCO }];
  return {
    id: assignment.routeId,
    name: assignment.routeName.trim() || base?.name || assignment.routeId,
    sector: [assignment.zone, assignment.sector].filter(Boolean).join(' · ') || base?.sector || '',
    color: routeColor(assignment.routeId, base?.color),
    truck: assignment.truck.trim() || base?.truck || '',
    service: assignment.service,
    streets: assignment.routeSummary.trim() || base?.streets || assignment.sector,
    schedule: `${assignment.startTime}–${assignment.endTime}`,
    days: daysLabel(assignment.days),
    points,
    geofence: base?.geofence ?? [],
    referenceStop: points[Math.floor(points.length / 2)],
  };
}

export function useAppRoutes(override?: RouteAssignment[]) {
  const [loaded, setLoaded] = useState<RouteAssignment[]>([]);

  useEffect(() => {
    if (override) return;
    let active = true;
    void loadAssignments().then((result) => { if (active) setLoaded(result.assignments); });
    return () => { active = false; };
  }, [override]);

  const assignments = override ?? loaded;

  const routes = useMemo<DemoRoute[]>(() => {
    const list = [...DEMO_ROUTES];
    const seen = new Set(list.map((route) => route.id));
    for (const assignment of activeAssignments(assignments)) {
      if (!assignment.routeId || seen.has(assignment.routeId)) continue;
      seen.add(assignment.routeId);
      list.push(routeFromAssignment(assignment));
    }
    return list;
  }, [assignments]);

  useEffect(() => {
    setRouteCatalog(routes);
  }, [routes]);

  return { routes, assignments };
}

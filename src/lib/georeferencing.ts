import { REAL_ROUTES } from './route-catalog.ts';
import { ROUTE_PATHS } from './route-paths.ts';

/** All routes and service points here are approximate TEST data, not official routes. */
export type Coordinate = { latitude: number; longitude: number };
export const PILLCO: Coordinate = { latitude: -9.9615, longitude: -76.2442 };
const point = (latitude: number, longitude: number): Coordinate => ({ latitude, longitude });

/* ---------------------------------------------------------------------------
 * Base cartography configuration.
 *
 * La app NO incluye claves de API de terceros en el bundle. Por defecto usa las
 * teselas libres de OpenStreetMap. Si se quiere cartografía de Google, se
 * configura un proxy propio del servidor con `EXPO_PUBLIC_MAP_TILES_PROXY_URL`
 * (plantilla con `{z}/{x}/{y}`); el secreto queda solo en el servidor.
 * ------------------------------------------------------------------------- */
export const OSM_TILES_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
export type MapTiles = {
  provider: 'osm' | 'google';
  url: string;
  attribution: string;
  apiKey?: string;
  sessionUrl?: string;
};
const MAP_TILES_PROXY_URL = (process.env.EXPO_PUBLIC_MAP_TILES_PROXY_URL || '').trim();

/** Teselas desde un proxy propio (sin clave en el navegador) u OpenStreetMap. */
export function mapTiles(): MapTiles {
  if (/^https:\/\//i.test(MAP_TILES_PROXY_URL)) {
    return {
      provider: 'osm',
      url: MAP_TILES_PROXY_URL,
      attribution: '&copy; <a href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer">Google</a>',
    };
  }
  return { provider: 'osm', url: OSM_TILES_URL, attribution: OSM_ATTRIBUTION };
}

export type RouteService = 'segregacion' | 'general';
export type DemoRoute = {
  id: string; name: string; sector: string; color: string; truck: string;
  service: RouteService;
  streets: string; schedule: string; days: string; points: Coordinate[];
  geofence: Coordinate[]; referenceStop: Coordinate;
};

/** Colores solo para dibujar los trazos en el mapa; no identifican a la ruta. */
const ROUTE_COLORS = ['#0F62D6', '#F28A1E', '#0E7490', '#7C3AED', '#16A34A', '#DC2626'];
const ROUTE_TRUCKS = ['EP-01', 'EP-02', 'EP-03', 'EP-04', 'EP-05', 'EP-06'];

const DAY_LABELS: Record<string, string> = {
  lun: 'Lunes', mar: 'Martes', mie: 'Miércoles', jue: 'Jueves',
  vie: 'Viernes', sab: 'Sábado', dom: 'Domingo',
};

/** Trazados aproximados de respaldo (solo si falta el recorrido real). */
const ROUTE_FALLBACK_GEOMETRY: Coordinate[][] = [
  [point(-9.9561, -76.2489), point(-9.9581, -76.2480), point(-9.9603, -76.2471), point(-9.9624, -76.2462), point(-9.9644, -76.2453), point(-9.9661, -76.2446)],
  [point(-9.9618, -76.2502), point(-9.9613, -76.2484), point(-9.9608, -76.2466), point(-9.9602, -76.2448), point(-9.9596, -76.2430), point(-9.9590, -76.2412)],
  [point(-9.9582, -76.2430), point(-9.9600, -76.2422), point(-9.9618, -76.2414), point(-9.9637, -76.2406), point(-9.9656, -76.2398)],
  [point(-9.9561, -76.2480), point(-9.9581, -76.2471), point(-9.9603, -76.2462), point(-9.9624, -76.2453), point(-9.9644, -76.2444), point(-9.9661, -76.2437)],
  [point(-9.9626, -76.2502), point(-9.9621, -76.2484), point(-9.9616, -76.2466), point(-9.9610, -76.2448), point(-9.9604, -76.2430), point(-9.9598, -76.2412)],
  [point(-9.9574, -76.2430), point(-9.9592, -76.2422), point(-9.9610, -76.2414), point(-9.9629, -76.2406), point(-9.9648, -76.2398)],
];

/** Trazados generados desde OpenStreetMap (ver scripts/generate-route-paths.mjs). */
const ROUTE_GEOMETRY: Coordinate[][] = REAL_ROUTES.map((route, index) => {
  const generated = ROUTE_PATHS[route.id];
  if (generated?.points?.length > 1) {
    return generated.points.map(([latitude, longitude]) => point(latitude, longitude));
  }
  // Respaldo: aproximación anterior si faltara el trazado generado.
  return ROUTE_FALLBACK_GEOMETRY[index] ?? ROUTE_FALLBACK_GEOMETRY[0];
});

function geofenceAround(points: Coordinate[]): Coordinate[] {
  const padding = 0.0015;
  const latitudes = points.map((p) => p.latitude);
  const longitudes = points.map((p) => p.longitude);
  return [
    point(Math.min(...latitudes) - padding, Math.min(...longitudes) - padding),
    point(Math.min(...latitudes) - padding, Math.max(...longitudes) + padding),
    point(Math.max(...latitudes) + padding, Math.max(...longitudes) + padding),
    point(Math.max(...latitudes) + padding, Math.min(...longitudes) - padding),
  ];
}

function streetSummary(notes: string): string {
  const clean = notes.replace(/^Recorrido:\s*/i, '').replace(/[.;]$/, '').trim();
  const streets = clean.split(',').map((street) => street.trim()).filter(Boolean);
  return streets.slice(0, 8).join(', ') + (streets.length > 8 ? '…' : '');
}

/** Las seis rutas numeradas del catálogo, con trazado y geocerca de prueba. */
export const DEMO_ROUTES: DemoRoute[] = REAL_ROUTES.map((route, index) => {
  const points = ROUTE_GEOMETRY[index] ?? ROUTE_GEOMETRY[0];
  return {
    id: route.id,
    name: route.code,
    sector: `${route.zone} · ${route.sector}`,
    service: route.service,
    color: ROUTE_COLORS[index % ROUTE_COLORS.length],
    truck: ROUTE_TRUCKS[index % ROUTE_TRUCKS.length],
    streets: streetSummary(route.notes),
    schedule: `${route.startTime}–${route.endTime}`,
    days: DAY_LABELS[route.day] ?? route.day,
    points,
    geofence: geofenceAround(points),
    referenceStop: points[Math.floor(points.length / 2)],
  };
});


export type MapPoint = {
  id: string; coordinate: Coordinate; title: string;
  /** `segregation` marks a registered neighbour's house, not a public collection point. */
  kind: 'critical' | 'recycling' | 'segregation' | 'report' | 'selected' | 'home' | 'user';
};
export const DEMO_POINTS: MapPoint[] = [
  { id: 'critico-1', kind: 'critical', title: 'Punto crítico de prueba · Cayhuayna', coordinate: point(-9.9617, -76.2470) },
  { id: 'critico-2', kind: 'critical', title: 'Punto crítico de prueba · sector este', coordinate: point(-9.9630, -76.2410) },
  { id: 'reciclaje-1', kind: 'recycling', title: 'Punto de segregación · Universitaria', coordinate: point(-9.9599, -76.2475) },
  { id: 'reciclaje-2', kind: 'recycling', title: 'Punto de segregación · Juan Velasco', coordinate: point(-9.9600, -76.2440) },
];

export function isCoordinate(value: unknown): value is Coordinate {
  if (!value || typeof value !== 'object') return false;
  const p = value as Coordinate;
  return Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
}

export function distanceMeters(a: Coordinate, b: Coordinate): number {
  const rad = Math.PI / 180;
  const s = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, s))));
}

/**
 * Distancias acumuladas a lo largo de un trazo, calculadas una sola vez y
 * reutilizadas. `advanceFleet`, `positionAlongRoute`, `stopArrival` y
 * `arrivalTo` las consultan cada segundo; recalcular los cosenos de la fórmula
 * de Haversine en cada tick saturaba el hilo de JavaScript y hacía que los
 * botones tardaran en reaccionar al abrir la app.
 */
const cumulativeCache = new WeakMap<Coordinate[], number[]>();

function cumulativeDistances(points: Coordinate[]): number[] {
  const cached = cumulativeCache.get(points);
  if (cached) return cached;
  const distances: number[] = [0];
  let accumulated = 0;
  for (let i = 1; i < points.length; i++) {
    accumulated += distanceMeters(points[i - 1], points[i]);
    distances.push(accumulated);
  }
  cumulativeCache.set(points, distances);
  return distances;
}

export function routeLength(points: Coordinate[]): number {
  const distances = cumulativeDistances(points);
  return distances.length ? distances[distances.length - 1] : 0;
}

export function positionAlongRoute(points: Coordinate[], meters: number): Coordinate {
  if (!points.length) return { ...PILLCO };
  const cumulative = cumulativeDistances(points);
  let remaining = Math.max(0, meters);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const length = cumulative[i] - cumulative[i - 1];
    if (length === 0) continue;
    if (remaining <= length) {
      const t = remaining / length;
      return point(a.latitude + (b.latitude - a.latitude) * t, a.longitude + (b.longitude - a.longitude) * t);
    }
    remaining -= length;
  }
  return { ...points[points.length - 1] };
}

/** Ray casting, treating the polygon boundary as inside (avoids edge flicker). */
export function isInsideGeofence(p: Coordinate, polygon: Coordinate[]): boolean {
  if (!isCoordinate(p) || polygon.length < 3 || polygon.some((v) => !isCoordinate(v))) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    const cross = (p.longitude - a.longitude) * (b.latitude - a.latitude) - (p.latitude - a.latitude) * (b.longitude - a.longitude);
    if (Math.abs(cross) < 1e-12 && p.longitude >= Math.min(a.longitude, b.longitude) - 1e-10 && p.longitude <= Math.max(a.longitude, b.longitude) + 1e-10
      && p.latitude >= Math.min(a.latitude, b.latitude) - 1e-10 && p.latitude <= Math.max(a.latitude, b.latitude) + 1e-10) return true;
    if ((a.latitude > p.latitude) !== (b.latitude > p.latitude)
      && p.longitude < (b.longitude - a.longitude) * (p.latitude - a.latitude) / (b.latitude - a.latitude) + a.longitude) inside = !inside;
  }
  return inside;
}

export type VehicleStatus = 'pendiente' | 'en_curso' | 'completada';
export type SimulatedVehicle = { routeId: string; meters: number; status: VehicleStatus; deviating: boolean };
export const SIMULATION_TIME_SCALE = 5;
export const TRUCK_SPEED_MPS = 20 / 3.6;

/** A stable TEST assignment per account; no claim of a municipal dispatch. */
export function assignedDemoRoute(userId: string): DemoRoute {
  const hash = Array.from(userId).reduce((n, ch) => (n + ch.charCodeAt(0)) % DEMO_ROUTES.length, 0);
  return DEMO_ROUTES[hash];
}

/**
 * Un trazo guardado con muy pocos puntos corresponde al tramo recto de las
 * versiones anteriores; en ese caso conviene conservar el recorrido real.
 */
export function isDetailedRoute(points: Coordinate[]): boolean {
  return points.length >= 8;
}

/**
 * Sustituye el trazado de una ruta de referencia por el que el administrador
 * dibujó en el panel. La simulación y los mapas leen `DEMO_ROUTES`, así que el
 * cambio se refleja en cuanto la pantalla se vuelve a renderizar.
 */
export function applyRouteGeometry(routeId: string, points: Coordinate[]): boolean {
  const route = DEMO_ROUTES.find((item) => item.id === routeId);
  if (!route || !isDetailedRoute(points)) return false;
  route.points = points.map((point) => ({ latitude: point.latitude, longitude: point.longitude }));
  route.referenceStop = route.points[Math.floor(route.points.length / 2)];
  const padding = 0.0015;
  const latitudes = route.points.map((point) => point.latitude);
  const longitudes = route.points.map((point) => point.longitude);
  route.geofence = [
    { latitude: Math.min(...latitudes) - padding, longitude: Math.min(...longitudes) - padding },
    { latitude: Math.min(...latitudes) - padding, longitude: Math.max(...longitudes) + padding },
    { latitude: Math.max(...latitudes) + padding, longitude: Math.max(...longitudes) + padding },
    { latitude: Math.max(...latitudes) + padding, longitude: Math.min(...longitudes) - padding },
  ];
  return true;
}

export function initialFleet(driverRouteId?: string): SimulatedVehicle[] {
  return DEMO_ROUTES.map((route, i) => ({
    routeId: route.id, meters: driverRouteId === route.id ? 0 : routeLength(route.points) * i * 0.1,
    status: driverRouteId === route.id ? 'pendiente' : 'en_curso', deviating: false,
  }));
}

export function advanceFleet(fleet: SimulatedVehicle[], realSeconds: number): SimulatedVehicle[] {
  if (!Number.isFinite(realSeconds) || realSeconds <= 0) return fleet;
  return fleet.map((vehicle) => {
    const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId);
    if (vehicle.status !== 'en_curso' || !route) return vehicle;
    const total = routeLength(route.points);
    const meters = Math.min(total, vehicle.meters + realSeconds * SIMULATION_TIME_SCALE * TRUCK_SPEED_MPS);
    return { ...vehicle, meters, status: meters >= total ? 'completada' : 'en_curso', deviating: meters >= total ? false : vehicle.deviating };
  });
}

export function vehiclePosition(vehicle: SimulatedVehicle): Coordinate {
  const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId) || DEMO_ROUTES[0];
  if (vehicle.deviating && vehicle.status === 'en_curso') {
    return point(route.referenceStop.latitude, Math.max(...route.geofence.map((p) => p.longitude)) + 0.0015);
  }
  return positionAlongRoute(route.points, vehicle.meters);
}

export function vehicleOutside(vehicle: SimulatedVehicle): boolean {
  const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId);
  return !!route && vehicle.status === 'en_curso' && !isInsideGeofence(vehiclePosition(vehicle), route.geofence);
}

export function stopArrival(vehicle: SimulatedVehicle): { passed: boolean; meters: number; minutes: number } {
  const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId) || DEMO_ROUTES[0];
  // `routeOffset` devuelve los metros recorridos hasta la parada de referencia y
  // queda en caché, así no se recorre el trazo entero en cada render por segundo.
  const targetMeters = routeOffset(route.points, route.referenceStop).meters;
  const remaining = targetMeters - vehicle.meters;
  return { passed: remaining < -20, meters: Math.max(0, Math.round(remaining)), minutes: Math.max(1, Math.ceil(Math.max(0, remaining) / TRUCK_SPEED_MPS / 60)) };
}

/**
 * Punto de la ruta más cercano a una dirección, medido en metros recorridos
 * desde el inicio. Permite estimar la llegada del camión al punto exacto que
 * guardó el ciudadano, aunque no esté justo sobre la polilínea.
 */
const offsetCache = new WeakMap<Coordinate[], Map<string, { meters: number; distance: number }>>();

export function routeOffset(points: Coordinate[], target: Coordinate): { meters: number; distance: number } {
  if (!points.length || !isCoordinate(target)) return { meters: 0, distance: Number.POSITIVE_INFINITY };
  if (points.length === 1) return { meters: 0, distance: distanceMeters(points[0], target) };
  // El resultado depende solo del trazo y del destino; ambos son estables entre
  // ticks, así que se guarda para no repetir el barrido de todo el recorrido
  // cada segundo (el domicilio y la parada de referencia no cambian solos).
  const targetKey = `${target.latitude.toFixed(6)},${target.longitude.toFixed(6)}`;
  let byTarget = offsetCache.get(points);
  const cached = byTarget?.get(targetKey);
  if (cached) return cached;
  // Local planar approximation around the target (adequate for a few kilometres).
  const latScale = 110540;
  const lngScale = 110320 * Math.cos(target.latitude * Math.PI / 180);
  const x = (p: Coordinate) => (p.longitude - target.longitude) * lngScale;
  const y = (p: Coordinate) => (p.latitude - target.latitude) * latScale;
  const cumulative = cumulativeDistances(points);
  let best = { meters: 0, distance: Number.POSITIVE_INFINITY };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const ax = x(a), ay = y(a), bx = x(b), by = y(b);
    const dx = bx - ax, dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq));
    const distance = Math.hypot(ax + dx * t, ay + dy * t);
    const segment = cumulative[i] - cumulative[i - 1];
    if (distance < best.distance) best = { meters: cumulative[i - 1] + segment * t, distance };
  }
  if (!byTarget) { byTarget = new Map(); offsetCache.set(points, byTarget); }
  byTarget.set(targetKey, best);
  return best;
}

export type PickupArrival = { passed: boolean; meters: number; minutes: number; distance: number };

/**
 * Ruta cuyo trazado pasa más cerca del punto. Sirve para asignar una casa del
 * padrón de segregación a la ruta que realmente pasa por su vereda, incluso
 * cuando las geocercas de prueba se superponen.
 */
export function nearestRouteForCoordinate(coordinate: Coordinate, routes: DemoRoute[] = DEMO_ROUTES): DemoRoute {
  const candidates = routes.length ? routes : DEMO_ROUTES;
  return [...candidates].sort((a, b) =>
    routeOffset(a.points, coordinate).distance - routeOffset(b.points, coordinate).distance)[0];
}

/** Llegada del camión al punto de recolección guardado por el ciudadano. */
export function arrivalTo(vehicle: SimulatedVehicle, target: Coordinate): PickupArrival {
  const route = DEMO_ROUTES.find((r) => r.id === vehicle.routeId) || DEMO_ROUTES[0];
  const closest = routeOffset(route.points, target);
  const remaining = closest.meters - vehicle.meters;
  return {
    passed: remaining < -20,
    meters: Math.max(0, Math.round(remaining)),
    minutes: Math.max(1, Math.ceil(Math.max(0, remaining) / TRUCK_SPEED_MPS / 60)),
    distance: Math.round(closest.distance),
  };
}

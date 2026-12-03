import {
  isCoordinate, positionAlongRoute, routeLength,
  type Coordinate, type DemoRoute,
} from '@/lib/georeferencing';

/**
 * Utilidades del trazo de rutas del panel administrativo.
 *
 * El administrador dibuja una polilínea sobre el mapa; aquí se normaliza, se
 * simplifica para no guardar cientos de puntos redundantes, se convierte a
 * GeoJSON y se resume con geocodificación inversa (OpenStreetMap Nominatim).
 */

export type RouteGeoJSON = { type: 'LineString'; coordinates: [number, number][] };

/** Límite defensivo para no guardar trazos absurdos ni saturar el mapa. */
const MAX_ROUTE_POINTS = 1200;

/** Redondeo a ~0.1 m: suficiente para una ruta y reduce el tamaño del JSON. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function toGeoJSON(points: Coordinate[]): RouteGeoJSON {
  return {
    type: 'LineString',
    coordinates: points.filter(isCoordinate).map((p) => [round(p.longitude), round(p.latitude)]),
  };
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || !Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

/** Acepta GeoJSON LineString, [[lat,lng]] o [{latitude,longitude}]. */
export function normalizeRoutePoints(value: unknown): Coordinate[] {
  let source = value;
  if (typeof source === 'string') {
    const text = source.trim();
    if (!text) return [];
    try { source = JSON.parse(text); } catch { return []; }
  }
  if (!source || typeof source !== 'object') return [];

  const geo = source as { type?: unknown; coordinates?: unknown };
  if (geo.type === 'LineString' && Array.isArray(geo.coordinates)) {
    return geo.coordinates
      .map((pair) => Array.isArray(pair) && pair.length >= 2
        ? { latitude: Number(pair[1]), longitude: Number(pair[0]) }
        : null)
      .filter(isCoordinate)
      .slice(0, MAX_ROUTE_POINTS);
  }

  if (!Array.isArray(source)) return [];
  return source
    .map((item) => {
      if (Array.isArray(item) && item.length >= 2) {
        return { latitude: Number(item[0]), longitude: Number(item[1]) };
      }
      if (item && typeof item === 'object') {
        const p = item as { latitude?: unknown; longitude?: unknown };
        return { latitude: Number(p.latitude), longitude: Number(p.longitude) };
      }
      return null;
    })
    .filter(isCoordinate)
    .slice(0, MAX_ROUTE_POINTS);
}

/** Douglas–Peucker sobre una proyección local en metros: elimina ruido del trazo libre. */
export function simplifyRoute(points: Coordinate[], toleranceMeters = 5): Coordinate[] {
  const clean = points.filter(isCoordinate).slice(0, 4000);
  if (clean.length <= 2) return clean;

  const meanLat = clean.reduce((sum, p) => sum + p.latitude, 0) / clean.length;
  const latScale = 110540;
  const lngScale = 110320 * Math.cos(meanLat * Math.PI / 180);
  const xy = clean.map((p) => [p.longitude * lngScale, p.latitude * latScale] as [number, number]);

  const keep = new Uint8Array(clean.length);
  keep[0] = 1;
  keep[clean.length - 1] = 1;
  const toleranceSq = toleranceMeters * toleranceMeters;
  const stack: [number, number][] = [[0, clean.length - 1]];

  while (stack.length) {
    const [first, last] = stack.pop()!;
    const [ax, ay] = xy[first];
    const [bx, by] = xy[last];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    let farthest = -1;
    let farthestSq = 0;

    for (let i = first + 1; i < last; i++) {
      const [px, py] = xy[i];
      const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
      const ex = ax + dx * t;
      const ey = ay + dy * t;
      const distanceSq = (px - ex) ** 2 + (py - ey) ** 2;
      if (distanceSq > farthestSq) { farthestSq = distanceSq; farthest = i; }
    }

    if (farthest !== -1 && farthestSq > toleranceSq) {
      keep[farthest] = 1;
      stack.push([first, farthest], [farthest, last]);
    }
  }

  const simplified = clean.filter((_, index) => keep[index] === 1);
  return simplified.length >= 2 ? simplified : clean;
}

/** Ruta de vista previa para el mapa (no representan datos operativos). */
export function routeFromPoints(
  points: Coordinate[],
  color: string,
  name = 'Trazo de la ruta',
  truck = '',
): DemoRoute {
  const valid = points.filter(isCoordinate);
  const latitudes = valid.map((p) => p.latitude);
  const longitudes = valid.map((p) => p.longitude);
  const padding = 0.0012;
  return {
    id: 'trazo-disenado',
    name,
    sector: 'Recorrido dibujado en el panel',
    service: 'segregacion',
    color,
    truck,
    streets: '',
    schedule: '',
    days: '',
    points: valid,
    geofence: [
      { latitude: Math.min(...latitudes) - padding, longitude: Math.min(...longitudes) - padding },
      { latitude: Math.min(...latitudes) - padding, longitude: Math.max(...longitudes) + padding },
      { latitude: Math.max(...latitudes) + padding, longitude: Math.max(...longitudes) + padding },
      { latitude: Math.max(...latitudes) + padding, longitude: Math.min(...longitudes) - padding },
    ],
    referenceStop: valid[Math.floor(valid.length / 2)] || { latitude: 0, longitude: 0 },
  };
}

/* ------------------------------ Geocodificación ---------------------------- */

type NominatimAddress = {
  road?: string; pedestrian?: string; residential?: string; footway?: string;
  path?: string; neighbourhood?: string; quarter?: string; suburb?: string;
};

const streetCache = new Map<string, string | null>();
const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function reverseStreet(point: Coordinate): Promise<string | null> {
  const key = `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`;
  if (streetCache.has(key)) return streetCache.get(key) ?? null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url = `${NOMINATIM}?format=jsonv2&zoom=18&addressdetails=1&accept-language=es`
      + `&lat=${encodeURIComponent(point.latitude)}&lon=${encodeURIComponent(point.longitude)}`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'Accept-Language': 'es' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Nominatim ${response.status}`);
    const data = await response.json() as { address?: NominatimAddress; display_name?: string };
    const address = data.address || {};
    const street = (address.road || address.pedestrian || address.residential || address.footway
      || address.path || address.neighbourhood || address.quarter || address.suburb || '').trim();
    const value = street || null;
    streetCache.set(key, value);
    return value;
  } catch {
    streetCache.set(key, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Muestreo adaptativo: más puntos en rutas largas, con un máximo por la política de Nominatim. */
const ROUTE_SAMPLE_SPACING_METERS = 800;
const MIN_ROUTE_SAMPLES = 4;
const MAX_ROUTE_SAMPLES = 12;
const NOMINATIM_DELAY_MS = 1100;

export function routeSampleCount(points: Coordinate[]): number {
  const clean = points.filter(isCoordinate);
  const total = routeLength(clean);
  if (total < 40) return 2;
  const byDistance = Math.ceil(total / ROUTE_SAMPLE_SPACING_METERS) + 1;
  return Math.max(MIN_ROUTE_SAMPLES, Math.min(MAX_ROUTE_SAMPLES, byDistance));
}

/** Puntos repartidos por la longitud del recorrido (inicio, intermedios y fin). */
export function sampleRoutePoints(points: Coordinate[], count = 4): Coordinate[] {
  const clean = points.filter(isCoordinate);
  if (!clean.length) return [];
  if (clean.length <= count) return clean;
  const total = routeLength(clean);
  if (total < 40) return [clean[0], clean[clean.length - 1]];
  const samples: Coordinate[] = [];
  for (let i = 0; i < count; i++) {
    samples.push(positionAlongRoute(clean, total * (i / (count - 1))));
  }
  // Evita geocodificar dos veces casi el mismo punto.
  return samples.filter((p, index) => index === 0
    || samples[index - 1].latitude !== p.latitude
    || samples[index - 1].longitude !== p.longitude);
}

/**
 * Resumen textual con las calles detectadas y la distancia total. El número de
 * puntos crece con la longitud del trazo (hasta 12) para no quedarse con solo
 * cuatro calles en recorridos largos. Respeta el límite de 1 solicitud/segundo
 * de Nominatim con una pausa entre puntos.
 */
export async function summarizeRoute(
  points: Coordinate[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ summary: string; streets: string[] }> {
  const clean = points.filter(isCoordinate);
  const distance = formatDistance(routeLength(clean));
  if (clean.length < 2) return { summary: '', streets: [] };

  const names: string[] = [];
  const samples = sampleRoutePoints(clean, routeSampleCount(clean));
  onProgress?.(0, samples.length);
  for (let i = 0; i < samples.length; i++) {
    if (i > 0) await wait(NOMINATIM_DELAY_MS);
    const street = await reverseStreet(samples[i]);
    if (street && !names.some((name) => name.toLowerCase() === street.toLowerCase())) {
      names.push(street);
    }
    onProgress?.(i + 1, samples.length);
  }

  const route = names.length ? names.join(' → ') : 'Trazo dibujado manualmente';
  return { summary: `${route} · ${distance}`, streets: names };
}

/** Fallback inmediato mientras la geocodificación responde. */
export function instantSummary(points: Coordinate[]): string {
  const distance = formatDistance(routeLength(points));
  return points.length > 1 ? `Recorrido de ${distance}` : '';
}

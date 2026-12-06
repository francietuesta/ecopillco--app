/**
 * Genera los trazados reales de las seis rutas (RUTA I–VI) siguiendo las calles
 * de OpenStreetMap y los guarda en src/lib/route-paths.ts.
 *
 * Uso puntual en desarrollo:
 *   node scripts/generate-route-paths.mjs
 *
 * 1. Descarga la geometría de todas las calles con nombre del distrito (Overpass).
 * 2. Ordena los tramos según los nombres de calle del catálogo.
 * 3. Rutea por calles con OSRM para unir los tramos por la red vial real.
 *
 * El resultado se guarda en el repositorio: la app nunca consulta estos
 * servicios en tiempo de ejecución.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const WAYS_CACHE = path.join(ROOT, 'node_modules', '.cache-osm-ways.json');
const BOUNDARY_CACHE = path.join(ROOT, 'node_modules', '.cache-pillco-boundary.json');
const OUTPUT = path.join(ROOT, 'src', 'lib', 'route-paths.ts');

const BBOX = '(-9.995,-76.285,-9.915,-76.205)';
const PILLCO = [-9.9615, -76.2442];
const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const ROUTES = [
  { id: 'ruta-1', notes: 'Calle San Andrés (cruce con Av. Juan Velasco Alvarado), Pje. S/N (cruce con Calle San Andrés), Jr. Corazón de Jesús, Jr. Bolivia, Av. Juan Velasco Alvarado, Calle Marte, Calle Venus, Pje. 30 de Mayo, Calle Argentina, Pje. Panamá, Pje. Cuba, Jr. Venezuela, Jr. Perú, Jr. Uruguay, Jr. México, Palestina, Jr. S/N, Av. Ingeniería, Jr. Paraguay, Calle Augusto Figueroa, Adalberto Varrallanos, Príncipe Illatupa, Calle Ricardo Flores, Monseñor Sardinas, Ubr. Santa Cecilia, Monseñor Sardinas, Av. Universitaria, Jr. Javier Pulgar Vidal, Psj. María de los Ángeles, Jr. Ricardo Palma, Pje. Ricardo Palma, Psj. Los Sauces, Av. Juan Velasco Alvarado, Jr. Daniel Alcides Carrión, Av. Universitaria, Calle Las Azucenas, Calle Los Sauces, Jr. Bellavista, Jr. Los Ciruelos, Jr. Los Duraznos, Jr. San Fausto, Jr. Las Fresas, Jr. Los Naranjos, Jr. Los Ciruelos.' },
  { id: 'ruta-2', notes: 'Jr. Guardia Civil, Av. Malecón Walker Soberón, Jr. Santa Rosa, Av. Universitaria, Av. Pillco Marca, Psj. Bethel, Jr. Los Alisos, Calle Andalucía, Pje. Los Claveles, Jr. Los Cerezos, Jr. Los Nísperos, Jr. Los Naranjos, Calle Andalucía, Jr. Los Mangos, Jr. Los Vilcos, Pje. Los Vilcos, Pje. Los Claveles, Jr. Los Cipreses, Pje. Los Nogales, Jr. Carlos Showin Ferrari, Av. Pillco Marca, Jr. Los Almendros, Jr. Los Jazmines, Jr. La Cantuta, Jr. Los Ficus, Pje. Sin Nombre, Av. Universitaria, Jr. Miraflores, Psj. Miraflores, Av. Pillco Marca; finaliza en Jr. Los Olivos (cruce con Av. Universitaria).' },
  { id: 'ruta-3', notes: 'Psj. Pillco Mozo, Av. Juan Velasco Alvarado, Jr. Las Fresas (intersección con Jr. Los Molles), Jr. Los Sauces hasta Av. Juan Velasco Alvarado, Jr. Los Naranjos, Jr. S/N, Jr. Las Palmeras hasta Jr. San Fausto, Jr. Los Olivos, Jr. Huallaga, Jr. San Martín de Porres, Jr. San Diego, Jr. Pillco Marca, Av. Juan, Jr. 28 de Julio, Av. Juan Velasco Alvarado, Jr. Bellavista, Jr. 28 de Julio, Psj. S/N, Jr. Unión, Av. Universitaria, Calle Las Brisas, Av. Universitaria, Jr. Victoria Guitarra hasta la Municipalidad, baja por Guitarra y entra al Psj. S/N, Calle Los Olivos, Jr. San Fausto, Calle 2 de Octubre, Av. Juan Velasco Alvarado; finaliza en Jr. Puente Piedra (cruce con Av. Universitaria).' },
  { id: 'ruta-4', notes: 'Calle Juan Velasco Alvarado (con Av. Universitaria), Av. Pillco Marca, Jr. Los Álamos, Pje. Juan Velasco Alvarado, Jr. Carlos Showin Ferrari, Jr. Los Álamos, Av. Universitaria, Jr. Los Pinos, Psj. Los Robles, Av. Pillco Marca, Psj. Los Pinos, Calle Los Sauces, Psj. Primavera, Psj. Las Palmas, Jr. Carlos Showin, Av. Universitaria, Calle Las Viñas, Psj. Los Jardines, Calle Carlos Showin, Calle Las Viñas, Av. Universitaria, Jr. Las Casuarinas, Jr. Las Palmas, Jr. Las Palmeras, Jr. Los Frutales; finaliza en Av. Pillco Marca (cruce con Av. Universitaria).' },
  { id: 'ruta-5', notes: 'Av. Juan Velasco Alvarado (cruce con Calle Puente Piedra), Jr. Los Álamos, Av. Universitaria, Av. Juan Velasco Alvarado, Jr. Los Pinos, Av. Universitaria, Jr. Los Cedros, Jr. San Fausto, Jr. Los Pinos, Jr. López Albújar, Pje. S/N de López, Av. Brasil, Jr. Bellavista hasta la Municipalidad, Av. Ingeniería, Av. Andrés Fernández Garrido, Av. Juan Velasco Alvarado, Pje. Los Jazmines, Av. Andrés Fernández Garrido, Jr. Los Frutales, Av. Andrés Fernández Garrido, Jr. Las Gardenias, Jr. Los Frutales, Jr. 5 de Mayo, Calle 2 de Mayo, Psj. Horacio Zevallos, Jr. San Juan, Jr. Los Nogales, Jr. Primavera, Av. Juan Velasco Alvarado, Calle La Esperanza, Jr. Los Pajulles; finaliza en Av. Juan Velasco Alvarado hasta la Municipalidad.' },
  { id: 'ruta-6', notes: 'Jr. Villa Hermosa 106, Av. Campo Verde, Psj. Los Rosales, Jr. Los Jazmines, Jr. Orquídeas, Psj. S/N, Jr. Las Palmeras, Av. Las Palmeras, Psj. Los Quinuales, Jr. Las Begonias, Jr. Los Álamos, Av. Los Ángeles, Jr. Ucayali (cuadra 1), Jr. Marañón, Carretera Central km 7, Av. San Cristóbal, Pje. Rosavero, Rosavero, Av. Corazón de Jesús, Jr. San Cristóbal, Jr. Granados, Jr. Santa Rosa, Jr. Nuevo Paraíso, Jr. S/N, Psj. Cevallos, Jr. Cafetal, Jr. Girasoles, Jr. Primavera, Jr. Los Fresnos, Psj. Las Orquídeas, Av. Cervantes hasta Carretera Central Huánuco-Lima, Jr. Buenos Aires, Jr. Santa Rosa, Jr. S/N, Carretera Central Huánuco-Lima, Pje. Santa Rosa, Jr. S/N, Calle S/N frente al Cuartel, Jr. que sube a espalda de la I.E. El Gran Maestro, Carretera Central Huánuco-Lima, espalda de la Moliera; termina en la Carretera Central Huánuco-Lima.' },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* --------------------------------------------------------------- utilidades */

const normalize = (value) => value
  .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** Nombre de calle limpio, sin aclaraciones ni tramos finales. */
function cleanStreet(raw) {
  let s = raw.replace(/^Recorrido:\s*/i, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s*\([^)]*\)/g, '');
  s = s.replace(/\s+(?:hasta|desde|con)\s+.*$/i, '');
  s = s.replace(/\s+km\s*\d+.*$/i, '');
  s = s.replace(/\s+\d+.*$/, '');
  s = s.replace(/[.;]$/, '').trim();
  if (!s) return null;
  if (/^(finaliza|termina|baja|espalda)/i.test(s)) return null;
  if (/S\/N|Sin Nombre|frente al|que sube|I\.E\.|Moliera|Municipalidad$/i.test(s)) return null;
  if (s.length < 5) return null;
  if (!/[a-záéíóúñ]/i.test(s)) return null;
  if (/^(Calle|Jirón|Avenida|Pasaje|Carretera)$/i.test(s)) return null;
  return s;
}

/** Expande abreviaturas al nombre que usa OpenStreetMap. */
function expandStreet(name) {
  return name
    .replace(/^Jr\.?\s+/i, 'Jirón ')
    .replace(/^Av\.?\s+/i, 'Avenida ')
    .replace(/^(Psj|Pje)\.?\s+/i, 'Pasaje ')
    .replace(/^Ubr\.?\s+/i, '')
    .replace(/^Avenida Juan$/i, 'Avenida Juan Velasco Alvarado');
}

function metersBetween(a, b) {
  const rad = Math.PI / 180;
  const s = Math.sin((b[0] - a[0]) * rad / 2) ** 2
    + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, s))));
}

/* ------------------------------------------------------------ OpenStreetMap */

async function fetchWays() {
  if (fs.existsSync(WAYS_CACHE)) {
    const cached = JSON.parse(fs.readFileSync(WAYS_CACHE, 'utf8'));
    if (Array.isArray(cached) && cached.length > 100) return cached;
  }
  const query = `[out:json][timeout:180];way${BBOX}["highway"]["name"];out tags geom;`;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        console.log(`Overpass: ${endpoint} (intento ${attempt + 1})`);
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'EcoPillcoApp/1.0 (route geometry)',
            Accept: 'application/json',
          },
          body: `data=${encodeURIComponent(query)}`,
        });
        if (!response.ok) { await sleep(3000 * (attempt + 1)); continue; }
        const data = await response.json();
        const ways = (data.elements || []).filter((element) => element.type === 'way' && element.geometry?.length > 1);
        if (ways.length < 100) { await sleep(3000); continue; }
        fs.writeFileSync(WAYS_CACHE, JSON.stringify(ways));
        console.log(`Overpass: ${ways.length} tramos con geometría`);
        return ways;
      } catch (error) {
        console.log(`Overpass error: ${error.message}`);
        await sleep(3000 * (attempt + 1));
      }
    }
  }
  throw new Error('No se pudo descargar la geometría de calles.');
}

/** Índice de nombres normalizados a tramos con geometría. */
function indexWays(ways) {
  const index = new Map();
  for (const way of ways) {
    const key = normalize(way.tags?.name || '');
    if (!key) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(way);
  }
  return index;
}

/**
 * Busca los tramos de una calle. Prioriza coincidencia exacta del nombre y,
 * si no hay, prueba sin el tipo de vía (Jr./Av./Calle).
 */
function findWays(index, street) {
  const full = normalize(street);
  const bare = normalize(street.replace(/^(Jirón|Avenida|Calle|Pasaje|Carretera)\s+/i, ''));
  const exact = index.get(full);
  if (exact?.length) return exact;
  const hits = [];
  const words = (value) => value.split(' ').filter((word) => word.length > 3
    && !['jiron', 'avenida', 'calle', 'pasaje', 'carretera', 'prolongacion'].includes(word));
  const target = words(bare);
  for (const [key, ways] of index) {
    if (key === bare || key.endsWith(` ${bare}`) || bare.endsWith(` ${key}`)) {
      hits.push(...ways);
      continue;
    }
    if (target.length < 2) continue;
    const keyWords = words(key);
    const shared = target.filter((word) => keyWords.includes(word)).length;
    if (shared >= 2 || (shared === 1 && target.length === 1)) hits.push(...ways);
  }
  return hits;
}

/** Nodo más cercano de un tramo a un punto. */
function nearestNode(way, target) {
  let best = null;
  let distance = Infinity;
  for (const node of way.geometry) {
    const point = [node.lat, node.lon];
    const value = target ? metersBetween(target, point) : 0;
    if (value < distance) { distance = value; best = point; }
  }
  return { point: best, distance };
}

/* ------------------------------------------------------------------ rutas */

async function osrm(anchors) {
  const pathValue = anchors.map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${pathValue}?overview=full&geometries=geojson&continue_straight=false`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`OSRM ${response.status}`);
  const data = await response.json();
  if (data.code !== 'Ok' || !data.routes?.length) throw new Error(`OSRM ${data.code}`);
  return data.routes[0].geometry.coordinates.map(([lon, lat]) => [lat, lon]);
}

/** Reduce el trazo conservando la forma (Douglas-Peucker). */
function simplify(points, tolerance = 0.00004) {
  if (points.length <= 2) return points;
  const [first, last] = [points[0], points[points.length - 1]];
  let index = -1;
  let max = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [lat, lon] = points[i];
    const dx = last[1] - first[1];
    const dy = last[0] - first[0];
    const length = Math.hypot(dx, dy) || 1;
    const distance = Math.abs(dy * (lon - first[1]) - dx * (lat - first[0])) / length;
    if (distance > max) { max = distance; index = i; }
  }
  if (max <= tolerance) return [first, last];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

/** Punto del tramo más cercano al punto anterior; así no se recorre dos veces. */
function wayAnchors(way, previous) {
  return [nearestNode(way, previous || PILLCO).point];
}

/** Límite administrativo del distrito para descartar calles de Huánuco/Amarilis. */
async function fetchBoundary() {
  if (fs.existsSync(BOUNDARY_CACHE)) {
    try {
      const cached = JSON.parse(fs.readFileSync(BOUNDARY_CACHE, 'utf8'));
      if (cached?.type) return cached;
    } catch { /* se vuelve a descargar */ }
  }
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&polygon_geojson=1&q='
    + encodeURIComponent('Pillco Marca, Huánuco, Peru');
  const response = await fetch(url, { headers: { 'User-Agent': 'EcoPillcoApp/1.0 (route geometry)' } });
  const data = await response.json();
  const feature = Array.isArray(data) ? data.find((item) => item.geojson && /Polygon/.test(item.geojson.type)) : null;
  if (!feature) throw new Error('No se pudo obtener el límite del distrito.');
  fs.writeFileSync(BOUNDARY_CACHE, JSON.stringify(feature.geojson));
  return feature.geojson;
}

function pointInRing(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function insideDistrict(point, geojson) {
  const polygons = geojson.type === 'Polygon' ? [geojson.coordinates] : geojson.type === 'MultiPolygon' ? geojson.coordinates : [];
  return polygons.some((polygon) => pointInRing(point, polygon[0]) && !polygon.slice(1).some((ring) => pointInRing(point, ring)));
}

function filterWaysByDistrict(ways, boundary) {
  return ways.filter((way) => way.geometry.some((node) => insideDistrict([node.lon, node.lat], boundary)));
}

async function main() {
  const rawWays = await fetchWays();
  const boundary = await fetchBoundary();
  const ways = filterWaysByDistrict(rawWays, boundary);
  console.log(`Calles dentro del distrito: ${ways.length} de ${rawWays.length}`);
  const index = indexWays(ways);
  const output = {};

  for (const route of ROUTES) {
    const streets = [...new Set(route.notes.split(/[,;]/).map(cleanStreet).filter(Boolean).map(expandStreet))];
    const anchors = [];
    const missing = [];
    let previous = null;

    for (const street of streets) {
      const candidates = findWays(index, street);
      if (!candidates.length) { missing.push(street); continue; }
      // Preferimos el tramo más cercano al punto anterior para mantener continuidad.
      let chosen = candidates[0];
      if (previous) {
        chosen = candidates.reduce((best, way) => {
          const a = nearestNode(way, previous).distance;
          const b = nearestNode(best, previous).distance;
          return a < b ? way : best;
        }, candidates[0]);
        const near = nearestNode(chosen, previous);
        if (near.distance > 1800) { missing.push(`${street} (lejos)`); continue; }
      } else {
        // En el primer tramo elegimos el más cercano al centro del distrito.
        chosen = candidates.reduce((best, way) => {
          const a = nearestNode(way, PILLCO).distance;
          const b = nearestNode(best, PILLCO).distance;
          return a < b ? way : best;
        }, candidates[0]);
      }
      for (const point of wayAnchors(chosen, previous)) {
        if (!anchors.length || metersBetween(anchors[anchors.length - 1], point) > 25) anchors.push(point);
      }
      previous = anchors[anchors.length - 1];
    }

    if (anchors.length < 4) {
      console.log(`${route.id}: solo ${anchors.length} anclas; se omite`);
      continue;
    }
    try {
      const raw = await osrm(anchors);
      const points = simplify(raw);
      let distance = 0;
      for (let i = 1; i < points.length; i += 1) distance += metersBetween(points[i - 1], points[i]);
      output[route.id] = {
        points: points.map(([lat, lon]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))]),
        distanceMeters: Math.round(distance),
      };
      console.log(`${route.id}: ${anchors.length} anclas, ${points.length} puntos, ${(distance / 1000).toFixed(2)} km, faltan ${missing.length}`);
      if (missing.length) console.log(`   sin tramo: ${missing.join(' | ')}`);
    } catch (error) {
      console.log(`${route.id}: OSRM falló (${error.message})`);
    }
    await sleep(1200);
  }

  const header = `/**\n * Trazados reales de las rutas RUTA I–VI, generados a partir de los nombres de\n * calle del catálogo con OpenStreetMap (Overpass) y ruteados por calles con\n * OSRM. Cada punto es [latitud, longitud].\n *\n * Generado por scripts/generate-route-paths.mjs. No editar a mano.\n */\nexport type RoutePathPoint = [number, number];\n\nexport type RoutePath = { points: RoutePathPoint[]; distanceMeters: number };\n\nexport const ROUTE_PATHS: Record<string, RoutePath> = `;
  fs.writeFileSync(OUTPUT, `${header}${JSON.stringify(output, null, 2)};\n`);
  console.log(`\nEscrito ${OUTPUT}`);
}

await main();

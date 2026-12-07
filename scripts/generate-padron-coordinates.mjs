/**
 * Genera las coordenadas referenciales de las casas del Padrón General 2026.
 *
 * Uso:
 *   node scripts/generate-padron-coordinates.mjs
 *
 * - Lee el padrón incluido en la app (`src/constants/padron-general.ts`).
 * - Usa la geometría de calles de OpenStreetMap cacheada por
 *   `scripts/generate-route-paths.mjs` (node_modules/.cache-osm-ways.json).
 * - Ubica cada casa sobre la calle de su dirección. Si la dirección no se
 *   reconoce, la reparte sobre el recorrido de su ruta de segregación.
 * - Escribe `src/constants/padron-coordinates.ts` para que la app dibuje las
 *   casas sin depender de internet.
 * - Escribe una migración con las coordenadas de las 601 casas con DNI.
 *
 * El resultado es referencial: acerca cada vivienda a su calle y a su ruta.
 * El administrador puede corregir el punto exacto desde el panel de segregación.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PADRON_FILE = path.join(ROOT, 'src', 'constants', 'padron-general.ts');
const ROUTES_FILE = path.join(ROOT, 'src', 'lib', 'route-paths.ts');
const WAYS_CACHE = path.join(ROOT, 'node_modules', '.cache-osm-ways.json');
const OUTPUT_COORDINATES = path.join(ROOT, 'src', 'constants', 'padron-coordinates.ts');
const OUTPUT_MIGRATION = path.join(ROOT, 'supabase', 'migrations', '202612060002_padron_house_coordinates.sql');

const PILLCO = { latitude: -9.9615, longitude: -76.2442 };
const BOUNDS = { minLat: -10.02, maxLat: -9.90, minLng: -76.30, maxLng: -76.18 };

/* ------------------------------- lectura ---------------------------------- */

function readArrayLiteral(file) {
  const source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf('[');
  const end = source.lastIndexOf('];');
  if (start < 0 || end < 0) throw new Error(`No se encontró el arreglo en ${file}`);
  return new Function(`return ${source.slice(start, end + 1)}`)();
}

function readRoutePaths() {
  const source = fs.readFileSync(ROUTES_FILE, 'utf8');
  const start = source.indexOf('{', source.indexOf('ROUTE_PATHS'));
  const end = source.lastIndexOf('};');
  if (start < 0 || end < 0) throw new Error('No se encontró ROUTE_PATHS');
  return new Function(`return ${source.slice(start, end + 1)}`)();
}

/* ------------------------------ utilidades -------------------------------- */

const norm = (value) => String(value || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'san', 'santa', 'urb', 'urbanizacion', 'primer', 'primera', '1er', '1ra']);

function stripType(value) {
  return value
    .replace(/^(avenida|av|jiron|jr|calle|pasaje|psj|pje|psje|jsje|urbanizacion|urb|ubr|prolongacion|prolg|carretera)\s+/, '')
    .trim();
}

function typeOf(value) {
  const text = norm(value);
  if (/^(av|avenida)\b/.test(text)) return 'avenida';
  if (/^(jr|jiron)\b/.test(text)) return 'jiron';
  if (/^calle\b/.test(text)) return 'calle';
  if (/^(psj|pje|psje|jsje|pasaje)\b/.test(text)) return 'pasaje';
  if (/^(urb|ubr|urbanizacion)\b/.test(text)) return 'urbanizacion';
  if (/^carretera\b/.test(text)) return 'carretera';
  return '';
}

/** Texto de la dirección sin número de casa, manzana, lote ni aclaraciones. */
function streetCandidate(address) {
  let text = String(address || '');
  text = text.replace(/\([^)]*\)/g, ' ');
  text = text.split(/\s+(?:con|y)\s+/i)[0];
  text = text.split(/\s+[-–]\s+/)[0];
  text = text.replace(/^(primer|primera|1er|1ra)\s+/i, '');
  text = text.replace(/^(psje|jsje|psj|pje)\.?\s+/i, 'Psj. ');
  text = text.replace(/^(ubr|urb)[.,]?\s+/i, 'Urb. ');
  text = text.replace(
    /\b(?:mz[a-z0-9]*|manzana|lt|lote|lot[a-z0-9]*|nro|n\s*°|s\/n|int|interior|km|parcela|piso|dpto|departamento)\b[\s\S]*$/i,
    ' ',
  );
  text = text.replace(/\s+[a-z]?\d+[a-z0-9-]*\s*$/i, ' ');
  text = text.replace(/[.,;]+$/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (!text || /^(calle|jiron|jr|avenida|av|pasaje|psj|pje|urb|ubr)$/i.test(text)) return '';
  return text;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function tokens(value) {
  return value.split(' ').filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function sameToken(a, b) {
  if (a === b) return true;
  const distance = levenshtein(a, b);
  if (distance === 0) return true;
  if (Math.max(a.length, b.length) >= 8) return distance <= 2;
  if (Math.max(a.length, b.length) >= 5) return distance <= 1;
  return false;
}

/* --------------------------- calles de OpenStreetMap ---------------------- */

if (!fs.existsSync(WAYS_CACHE)) {
  throw new Error('Falta node_modules/.cache-osm-ways.json. Ejecuta primero: node scripts/generate-route-paths.mjs');
}
const ways = JSON.parse(fs.readFileSync(WAYS_CACHE, 'utf8'));
const byName = new Map();
for (const way of ways) {
  const name = way.tags?.name;
  if (!name || !Array.isArray(way.geometry) || way.geometry.length < 2) continue;
  const full = norm(name);
  if (!full) continue;
  if (!byName.has(full)) byName.set(full, { name, ways: [] });
  byName.get(full).ways.push(way);
}
const bareIndex = new Map();
for (const [full, data] of byName) {
  const bare = stripType(full);
  if (!bare) continue;
  if (!bareIndex.has(bare)) bareIndex.set(bare, []);
  bareIndex.get(bare).push({ full, ...data });
}

const ALIASES = [
  [/principe illatupa/, 'jiron principe illathupa'],
  [/ricaldo palma/, 'jiron ricardo palma'],
  [/agusto figuera|augusto figuera|augusto figueroa/, 'jiron agusto figueroa'],
  [/ad ?alberto varallan/, 'calle adalberto varallanos'],
  [/jose varallan/, 'jiron jose varallanos'],
  [/primer psj los ficus|psj los ficus|pasaje los ficus/, 'pasaje los ficus'],
];

function findStreet(address) {
  const candidate = streetCandidate(address);
  if (!candidate) return null;
  const full = norm(candidate);
  const bare = stripType(full);
  if (!bare) return null;

  if (byName.has(full)) return byName.get(full);
  if (byName.has(bare)) return byName.get(bare);

  const exact = bareIndex.get(bare);
  if (exact?.length) {
    const wantedType = typeOf(candidate);
    return exact.find((item) => typeOf(item.full) === wantedType) ?? exact[0];
  }

  for (const [pattern, target] of ALIASES) {
    if (!pattern.test(bare)) continue;
    const data = byName.get(target);
    if (data) return data;
  }

  const wantedType = typeOf(candidate);
  const wantedTokens = tokens(bare);
  if (!wantedTokens.length) return null;
  let best = null;
  let bestScore = 0;

  for (const [name, data] of byName) {
    const nameBare = stripType(name);
    const nameTokens = tokens(nameBare);
    if (!nameTokens.length) continue;
    let shared = 0;
    for (const token of wantedTokens) {
      if (nameTokens.some((candidateToken) => sameToken(token, candidateToken))) shared++;
    }
    if (!shared) continue;
    const baseScore = shared / Math.max(wantedTokens.length, nameTokens.length);
    const typeBonus = wantedType && typeOf(name) === wantedType ? 0.25 : 0;
    const score = baseScore + typeBonus;
    const strongEnough = wantedTokens.length === 1 || shared >= 2 || baseScore >= 0.75;
    if (strongEnough && score > bestScore) {
      best = data;
      bestScore = score;
    }
  }

  return best;
}

/* --------------------------- asignación de puntos ------------------------- */

function uniquePoints(wayList) {
  const seen = new Set();
  const points = [];
  for (const way of wayList) {
    for (const node of way.geometry || []) {
      if (typeof node.lat !== 'number' || typeof node.lon !== 'number') continue;
      const key = `${node.lat.toFixed(6)},${node.lon.toFixed(6)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      points.push({ latitude: node.lat, longitude: node.lon });
    }
  }
  return points;
}

/** Ordena los puntos con el vecino más cercano para que formen un recorrido. */
function orderPoints(points) {
  if (points.length <= 2) return points;
  const remaining = points.slice();
  const ordered = [remaining.shift()];
  while (remaining.length) {
    const last = ordered[ordered.length - 1];
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const distance = (candidate.latitude - last.latitude) ** 2 + (candidate.longitude - last.longitude) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    ordered.push(remaining.splice(bestIndex, 1)[0]);
  }
  return ordered;
}

function offsetPoint(point, next, index) {
  const meters = 7 + (index % 3) * 3;
  const side = index % 2 === 0 ? 1 : -1;
  const dLat = (next?.latitude ?? point.latitude) - point.latitude;
  const dLng = (next?.longitude ?? point.longitude) - point.longitude;
  const length = Math.hypot(dLat, dLng);
  if (!length) return point;
  const perpLat = -dLng / length;
  const perpLng = dLat / length;
  const latitude = point.latitude + (perpLat * meters * side) / 111320;
  const longitude = point.longitude + (perpLng * meters * side) / (111320 * Math.cos(point.latitude * Math.PI / 180));
  return { latitude, longitude };
}

function spread(points, count) {
  const ordered = orderPoints(points);
  const result = [];
  for (let i = 0; i < count; i++) {
    const position = Math.min(ordered.length - 1, Math.floor(((i + 0.5) / count) * ordered.length));
    const point = ordered[position];
    const next = ordered[Math.min(position + 1, ordered.length - 1)];
    result.push(offsetPoint(point, next, i));
  }
  return result;
}

function inBounds(point) {
  return point.latitude >= BOUNDS.minLat && point.latitude <= BOUNDS.maxLat
    && point.longitude >= BOUNDS.minLng && point.longitude <= BOUNDS.maxLng;
}

/** Distancia aproximada en metros entre un punto y el trazado de una ruta. */
function distanceToRoute(point, route) {
  let best = Infinity;
  for (const [latitude, longitude] of route) {
    const dLat = (point.latitude - latitude) * 111320;
    const dLng = (point.longitude - longitude) * 111320 * Math.cos(latitude * Math.PI / 180);
    const distance = dLat * dLat + dLng * dLng;
    if (distance < best) best = distance;
  }
  return Math.sqrt(best);
}

/** Calles con el mismo nombre pueden repetirse lejos: se queda la que cruza la ruta. */
function waysNearRoute(wayList, route) {
  if (!route.length) return wayList;
  const near = wayList.filter((way) => way.geometry.some((node) => (
    typeof node.lat === 'number'
    && typeof node.lon === 'number'
    && distanceToRoute({ latitude: node.lat, longitude: node.lon }, route) <= 900
  )));
  return near.length ? near : [];
}

/* --------------------------------- proceso -------------------------------- */

const entries = readArrayLiteral(PADRON_FILE);
const routePaths = readRoutePaths();

const streetGroups = new Map();
const routeGroups = new Map();

for (const entry of entries) {
  const street = findStreet(entry.direccion);
  const routeId = entry.routeId || 'ruta-1';
  if (street) {
    const key = `${street.name}::${routeId}`;
    if (!streetGroups.has(key)) streetGroups.set(key, { ways: street.ways, routeId, entries: [] });
    streetGroups.get(key).entries.push(entry);
  } else {
    if (!routeGroups.has(routeId)) routeGroups.set(routeId, []);
    routeGroups.get(routeId).push(entry);
  }
}

const coordinatesByEntry = new Map();
let matched = 0;
let fallback = 0;

for (const group of streetGroups.values()) {
  const route = routePaths[group.routeId]?.points || [];
  const nearWays = waysNearRoute(group.ways, route);
  const points = uniquePoints(nearWays);
  if (points.length < 2) {
    if (!routeGroups.has(group.routeId)) routeGroups.set(group.routeId, []);
    routeGroups.get(group.routeId).push(...group.entries);
    continue;
  }
  const assigned = spread(points, group.entries.length);
  group.entries.forEach((entry, index) => {
    const point = assigned[index];
    if (inBounds(point)) {
      coordinatesByEntry.set(entry, point);
      matched++;
    } else {
      const routeId = entry.routeId || 'ruta-1';
      if (!routeGroups.has(routeId)) routeGroups.set(routeId, []);
      routeGroups.get(routeId).push(entry);
    }
  });
}

for (const [routeId, routeEntries] of routeGroups) {
  const route = routePaths[routeId]?.points || [];
  const points = route.map(([latitude, longitude]) => ({ latitude, longitude }));
  if (points.length < 2) {
    for (const entry of routeEntries) {
      coordinatesByEntry.set(entry, { ...PILLCO });
      fallback++;
    }
    continue;
  }
  const assigned = spread(points, routeEntries.length);
  routeEntries.forEach((entry, index) => {
    const point = assigned[index];
    coordinatesByEntry.set(entry, inBounds(point) ? point : { ...PILLCO });
    fallback++;
  });
}

/* ------------------------------ archivos ---------------------------------- */

const round = (value) => Number(value.toFixed(6));
const entriesLines = [];
entries.forEach((entry, index) => {
  const point = coordinatesByEntry.get(entry) ?? PILLCO;
  entriesLines.push(`  "${index}": [${round(point.latitude)}, ${round(point.longitude)}],`);
});

const header = `/**
 * Coordenadas referenciales de las casas del Padrón General 2026.
 *
 * Generado por scripts/generate-padron-coordinates.mjs a partir de las calles
 * de OpenStreetMap del distrito. Cada entrada usa el índice del arreglo
 * PADRON_GENERAL_2026. Las direcciones no reconocidas se ubican sobre el
 * recorrido de su ruta de segregación.
 *
 * Es una referencia visual: el administrador puede corregir el punto exacto
 * desde el panel de segregación.
 */
export const PADRON_COORDINATES: Record<string, [number, number]> = {
`;
const footer = '};\n';
fs.writeFileSync(OUTPUT_COORDINATES, header + entriesLines.join('\n') + '\n' + footer, 'utf8');

const uniqueDni = new Map();
entries.forEach((entry) => {
  if (!entry.dni) return;
  const point = coordinatesByEntry.get(entry) ?? PILLCO;
  uniqueDni.set(entry.dni, point);
});
const sqlValues = [...uniqueDni.entries()]
  .map(([dni, point]) => `  ('${dni}', ${round(point.latitude)}, ${round(point.longitude)})`)
  .join(',\n');

const migration = `-- Coordenadas del padrón de casas de segregación.
-- Generado por scripts/generate-padron-coordinates.mjs.
-- Aplicar después de 202612020004_segregation_dni_padron.sql.
--
-- Ubica las casas del padrón sobre su calle (OpenStreetMap) o, si la dirección
-- no se reconoce, sobre el recorrido de su ruta de segregación. Las 444 filas
-- sin DNI viven en el padrón local de la app y también se dibujan en el mapa.
-- Este archivo es idempotente.

begin;

update public.codigos_segregacion as c
set latitud = v.latitud,
    longitud = v.longitud
from (values
${sqlValues}
) as v(dni, latitud, longitud)
where c.dni = v.dni;

notify pgrst, 'reload schema';
commit;
`;
fs.writeFileSync(OUTPUT_MIGRATION, migration, 'utf8');

console.log(`Padrón: ${entries.length} casas`);
console.log(`Ubicadas sobre calles: ${matched}`);
console.log(`Ubicadas sobre su ruta (referencial): ${fallback}`);
console.log(`Con DNI (migración Supabase): ${uniqueDni.size}`);
console.log(`Escrito: ${path.relative(ROOT, OUTPUT_COORDINATES)}`);
console.log(`Escrito: ${path.relative(ROOT, OUTPUT_MIGRATION)}`);

import type { DayId, ServiceType } from '@/lib/route-assignments';

/**
 * Catálogo de las seis rutas reales de recolección selectiva (segregación).
 *
 * Cada ruta usa un identificador estable (`ruta-1`…`ruta-6`) y su número
 * oficial (`RUTA I`…`RUTA VI`). Este catálogo es la única fuente de rutas de la
 * aplicación: no existen rutas con nombres de color.
 */
export type CatalogRoute = {
  id: string;
  code: string;
  day: DayId;
  startTime: string;
  endTime: string;
  zone: string;
  sector: string;
  service: ServiceType;
  notes: string;
};

export const REAL_ROUTES: CatalogRoute[] = [
  {
    id: 'ruta-1', code: 'RUTA I', day: 'lun',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Calle San Andrés · Av. Juan Velasco Alvarado',
    service: 'segregacion',
    notes: 'Recorrido: Calle San Andrés (cruce con Av. Juan Velasco Alvarado), Pje. S/N (cruce con Calle San Andrés), Jr. Corazón de Jesús, Jr. Bolivia, Av. Juan Velasco Alvarado, Calle Marte, Calle Venus, Pje. 30 de Mayo, Calle Argentina, Pje. Panamá, Pje. Cuba, Jr. Venezuela, Jr. Perú, Jr. Uruguay, Jr. México, Palestina, Jr. S/N, Av. Ingeniería, Jr. Paraguay, Calle Augusto Figueroa, Adalberto Varrallanos, Príncipe Illatupa, Calle Ricardo Flores, Monseñor Sardinas, Ubr. Santa Cecilia, Monseñor Sardinas, Av. Universitaria, Jr. Javier Pulgar Vidal, Psj. María de los Ángeles, Jr. Ricardo Palma, Pje. Ricardo Palma, Psj. Los Sauces, Av. Juan Velasco Alvarado, Jr. Daniel Alcides Carrión, Av. Universitaria, Calle Las Azucenas, Calle Los Sauces, Jr. Bellavista, Jr. Los Ciruelos, Jr. Los Duraznos, Jr. San Fausto, Jr. Las Fresas, Jr. Los Naranjos, Jr. Los Ciruelos.',
  },
  {
    id: 'ruta-2', code: 'RUTA II', day: 'mar',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón',
    service: 'segregacion',
    notes: 'Recorrido: Jr. Guardia Civil, Av. Malecón Walker Soberón, Jr. Santa Rosa, Av. Universitaria, Av. Pillco Marca, Psj. Bethel, Jr. Los Alisos, Calle Andalucía, Pje. Los Claveles, Jr. Los Cerezos, Jr. Los Nísperos, Jr. Los Naranjos, Calle Andalucía, Jr. Los Mangos, Jr. Los Vilcos, Pje. Los Vilcos, Pje. Los Claveles, Jr. Los Cipreses, Pje. Los Nogales, Jr. Carlos Showin Ferrari, Av. Pillco Marca, Jr. Los Almendros, Jr. Los Jazmines, Jr. La Cantuta, Jr. Los Ficus, Pje. Sin Nombre, Av. Universitaria, Jr. Miraflores, Psj. Miraflores, Av. Pillco Marca; finaliza en Jr. Los Olivos (cruce con Av. Universitaria).',
  },
  {
    id: 'ruta-3', code: 'RUTA III', day: 'mie',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado',
    service: 'segregacion',
    notes: 'Recorrido: Psj. Pillco Mozo, Av. Juan Velasco Alvarado, Jr. Las Fresas (intersección con Jr. Los Molles), Jr. Los Sauces hasta Av. Juan Velasco Alvarado, Jr. Los Naranjos, Jr. S/N, Jr. Las Palmeras hasta Jr. San Fausto, Jr. Los Olivos, Jr. Huallaga, Jr. San Martín de Porres, Jr. San Diego, Jr. Pillco Marca, Av. Juan, Jr. 28 de Julio, Av. Juan Velasco Alvarado, Jr. Bellavista, Jr. 28 de Julio, Psj. S/N, Jr. Unión, Av. Universitaria, Calle Las Brisas, Av. Universitaria, Jr. Victoria Guitarra hasta la Municipalidad, baja por Guitarra y entra al Psj. S/N, Calle Los Olivos, Jr. San Fausto, Calle 2 de Octubre, Av. Juan Velasco Alvarado; finaliza en Jr. Puente Piedra (cruce con Av. Universitaria).',
  },
  {
    id: 'ruta-4', code: 'RUTA IV', day: 'jue',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Calle Juan Velasco Alvarado · Av. Universitaria',
    service: 'segregacion',
    notes: 'Recorrido: Calle Juan Velasco Alvarado (con Av. Universitaria), Av. Pillco Marca, Jr. Los Álamos, Pje. Juan Velasco Alvarado, Jr. Carlos Showin Ferrari, Jr. Los Álamos, Av. Universitaria, Jr. Los Pinos, Psj. Los Robles, Av. Pillco Marca, Psj. Los Pinos, Calle Los Sauces, Psj. Primavera, Psj. Las Palmas, Jr. Carlos Showin, Av. Universitaria, Calle Las Viñas, Psj. Los Jardines, Calle Carlos Showin, Calle Las Viñas, Av. Universitaria, Jr. Las Casuarinas, Jr. Las Palmas, Jr. Las Palmeras, Jr. Los Frutales; finaliza en Av. Pillco Marca (cruce con Av. Universitaria).',
  },
  {
    id: 'ruta-5', code: 'RUTA V', day: 'vie',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Av. Juan Velasco Alvarado · Calle Puente Piedra',
    service: 'segregacion',
    notes: 'Recorrido: Av. Juan Velasco Alvarado (cruce con Calle Puente Piedra), Jr. Los Álamos, Av. Universitaria, Av. Juan Velasco Alvarado, Jr. Los Pinos, Av. Universitaria, Jr. Los Cedros, Jr. San Fausto, Jr. Los Pinos, Jr. López Albújar, Pje. S/N de López, Av. Brasil, Jr. Bellavista hasta la Municipalidad, Av. Ingeniería, Av. Andrés Fernández Garrido, Av. Juan Velasco Alvarado, Pje. Los Jazmines, Av. Andrés Fernández Garrido, Jr. Los Frutales, Av. Andrés Fernández Garrido, Jr. Las Gardenias, Jr. Los Frutales, Jr. 5 de Mayo, Calle 2 de Mayo, Psj. Horacio Zevallos, Jr. San Juan, Jr. Los Nogales, Jr. Primavera, Av. Juan Velasco Alvarado, Calle La Esperanza, Jr. Los Pajulles; finaliza en Av. Juan Velasco Alvarado hasta la Municipalidad.',
  },
  {
    id: 'ruta-6', code: 'RUTA VI', day: 'sab',
    startTime: '06:30', endTime: '13:00', zone: 'Pillcomarca centro',
    sector: 'Jr. Villa Hermosa · Av. Campo Verde',
    service: 'segregacion',
    notes: 'Recorrido: Jr. Villa Hermosa 106, Av. Campo Verde, Psj. Los Rosales, Jr. Los Jazmines, Jr. Orquídeas, Psj. S/N, Jr. Las Palmeras, Av. Las Palmeras, Psj. Los Quinuales, Jr. Las Begonias, Jr. Los Álamos, Av. Los Ángeles, Jr. Ucayali (cuadra 1), Jr. Marañón, Carretera Central km 7, Av. San Cristóbal, Pje. Rosavero, Rosavero, Av. Corazón de Jesús, Jr. San Cristóbal, Jr. Granados, Jr. Santa Rosa, Jr. Nuevo Paraíso, Jr. S/N, Psj. Cevallos, Jr. Cafetal, Jr. Girasoles, Jr. Primavera, Jr. Los Fresnos, Psj. Las Orquídeas, Av. Cervantes hasta Carretera Central Huánuco-Lima, Jr. Buenos Aires, Jr. Santa Rosa, Jr. S/N, Carretera Central Huánuco-Lima, Pje. Santa Rosa, Jr. S/N, Calle S/N frente al Cuartel, Jr. que sube a espalda de la I.E. El Gran Maestro, Carretera Central Huánuco-Lima, espalda de la Moliera; termina en la Carretera Central Huánuco-Lima.',
  },
];

/**
 * Identificadores de versiones anteriores que pueden seguir guardados en
 * dispositivos o en filas ya existentes. Se traducen a la ruta numerada que
 * les corresponde para no mostrar datos antiguos con nombres de color.
 */
const LEGACY_ROUTE_IDS: Record<string, string> = {
  'ruta-verde': 'ruta-1',
  'ruta-azul': 'ruta-2',
  'ruta-violeta': 'ruta-3',
};

const LEGACY_ROUTE_NAMES: Record<string, string> = {
  'ruta verde': 'RUTA I',
  'ruta azul': 'RUTA II',
  'ruta violeta': 'RUTA III',
};

export function normalizeRouteId(value: string, routeName?: string): string {
  const key = value.trim().toLowerCase();
  if (!LEGACY_ROUTE_IDS[key]) return key;
  // El identificador antiguo era ambiguo (la misma clave se usaba para dos
  // rutas), así que el nombre oficial guardado tiene prioridad.
  const code = routeName?.trim().toUpperCase();
  const byCode = code ? REAL_ROUTES.find((route) => route.code === code) : undefined;
  return byCode?.id ?? LEGACY_ROUTE_IDS[key];
}

export function normalizeRouteName(value: string, fallbackId?: string): string {
  const cleaned = value.trim();
  const legacy = LEGACY_ROUTE_NAMES[cleaned.toLowerCase()];
  if (legacy) return legacy;
  if (cleaned) return cleaned;
  const route = fallbackId ? realRouteById(fallbackId) : undefined;
  return route?.code ?? '';
}

export function realRouteById(id: string): CatalogRoute | undefined {
  const normalized = normalizeRouteId(id);
  return REAL_ROUTES.find((route) => route.id === normalized);
}

export function realRouteByCode(code: string): CatalogRoute | undefined {
  return REAL_ROUTES.find((route) => route.code === code);
}

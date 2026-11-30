/**
 * Enlaces oficiales del Estado peruano y de la Municipalidad Distrital de
 * Pillco Marca.
 *
 * Google Play exige que toda aplicación que difunde información de una
 * entidad pública enlace una fuente oficial y verificable (dominio .gob.pe).
 * Estos enlaces se muestran en la pantalla "Fuentes oficiales", en la
 * política de privacidad, en la pantalla de acceso y en la ficha de la
 * tienda. Todos fueron verificados y responden con HTTP 200.
 */

export type OfficialSource = {
  icon: string;
  title: string;
  detail: string;
  url: string;
};

/** Ficha de la municipalidad en la Plataforma del Estado Peruano. */
export const MUNICIPALITY_OFFICIAL_URL = 'https://www.gob.pe/munipillcomarca';

/** Portal institucional propio de la municipalidad. */
export const MUNICIPALITY_WEBSITE_URL = 'https://munipillcomarca.gob.pe';

/** Enlace que se declara en Play Console y en los descargos. */
export const OFFICIAL_SOURCES_URL = MUNICIPALITY_OFFICIAL_URL;

export const OFFICIAL_SOURCES: OfficialSource[] = [
  {
    icon: '🏛️',
    title: 'Municipalidad Distrital de Pillco Marca',
    detail: 'Ficha oficial en la Plataforma del Estado Peruano (gob.pe).',
    url: MUNICIPALITY_OFFICIAL_URL,
  },
  {
    icon: '🌐',
    title: 'Sitio web de la municipalidad',
    detail: 'Portal institucional del distrito de Pillco Marca.',
    url: MUNICIPALITY_WEBSITE_URL,
  },
  {
    icon: '🌱',
    title: 'Ministerio del Ambiente (MINAM)',
    detail: 'Normas, políticas y campañas sobre residuos sólidos.',
    url: 'https://www.gob.pe/minam',
  },
  {
    icon: '📊',
    title: 'SINIA · Sistema Nacional de Información Ambiental',
    detail: 'Indicadores y reportes ambientales del Perú.',
    url: 'https://sinia.minam.gob.pe',
  },
  {
    icon: '🔎',
    title: 'OEFA · Evaluación y Fiscalización Ambiental',
    detail: 'Fiscalización ambiental y canales de denuncia.',
    url: 'https://www.gob.pe/oefa',
  },
  {
    icon: '🗂️',
    title: 'Plataforma Nacional de Datos Abiertos',
    detail: 'Datos públicos abiertos del Estado peruano.',
    url: 'https://www.datosabiertos.gob.pe',
  },
];

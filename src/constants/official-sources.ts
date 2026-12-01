/**
 * Enlaces oficiales que se declaran en la ficha de Google Play y en la
 * política de privacidad.
 *
 * La app funciona como aplicación independiente: no muestra una pantalla de
 * "fuentes" para no confundir al usuario. Google Play exige que la ficha
 * enlace una fuente oficial y verificable (dominio .gob.pe), y que la
 * descripción incluya el descargo de no afiliación. Ambos viven en
 * `store/play-store/descripcion.md`.
 *
 * Los enlaces fueron verificados y responden con HTTP 200.
 */

/** Ficha de la municipalidad en la Plataforma del Estado Peruano. */
export const MUNICIPALITY_OFFICIAL_URL = 'https://www.gob.pe/munipillcomarca';

/** Portal institucional propio de la municipalidad. */
export const MUNICIPALITY_WEBSITE_URL = 'https://munipillcomarca.gob.pe';

/** Enlace que se declara en Play Console y en los descargos. */
export const OFFICIAL_SOURCES_URL = MUNICIPALITY_OFFICIAL_URL;

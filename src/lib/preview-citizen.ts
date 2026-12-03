/**
 * Cuentas de vista previa para explicar el saldo de segregación.
 *
 * Las cuentas indicadas se muestran como si ya estuvieran empadronadas y
 * tuvieran entregas registradas, con cifras ficticias. Sirve para presentar la
 * pantalla tal como se verá cuando el padrón y los registros del camión estén
 * cargados.
 *
 * Es una vista previa local: no crea códigos ni entregas en Supabase. Si la
 * cuenta llega a vincular un código real, el saldo real tiene prioridad.
 * Para desactivarla, basta con quitar los correos de la lista.
 */

export const SEGREGATION_PREVIEW_EMAILS = [
  'yespinoc@gmail.com',
  'francietuesta@gmail.com',
  'francietuesta1@gmail.com',
];
export const SEGREGATION_PREVIEW_EMAIL = SEGREGATION_PREVIEW_EMAILS[0];
export const SEGREGATION_PREVIEW_CODE = 'ECO-SEG-0013';
export const SEGREGATION_PREVIEW_SECTOR = 'Cayhuayna · eje Universitaria';

export function isSegregationPreviewAccount(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  return clean !== '' && SEGREGATION_PREVIEW_EMAILS.includes(clean);
}

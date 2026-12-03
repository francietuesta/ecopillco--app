/**
 * Cuenta de vista previa para explicar el saldo de segregación.
 *
 * La cuenta del vecino Noel (`yespinoc@gmail.com`) se muestra como si ya
 * estuviera empadronada y tuviera entregas registradas, con cifras ficticias.
 * Sirve para presentar la pantalla tal como se verá cuando el padrón y los
 * registros del camión estén cargados.
 *
 * Es una vista previa local: no crea códigos ni entregas en Supabase. Si la
 * cuenta llega a vincular un código real, el saldo real tiene prioridad.
 * Para desactivarla, basta con vaciar `SEGREGATION_PREVIEW_EMAIL`.
 */

export const SEGREGATION_PREVIEW_EMAIL = 'yespinoc@gmail.com';
export const SEGREGATION_PREVIEW_CODE = 'ECO-SEG-0013';
export const SEGREGATION_PREVIEW_SECTOR = 'Cayhuayna · eje Universitaria';

export function isSegregationPreviewAccount(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  return clean !== '' && clean === SEGREGATION_PREVIEW_EMAIL;
}

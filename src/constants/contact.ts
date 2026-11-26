/**
 * Datos de contacto que se muestran en la política de privacidad, en la página
 * pública de eliminación de cuenta y en la pantalla "Mi cuenta".
 *
 * Google Play exige un canal público para solicitar la eliminación de la
 * cuenta, así que este correo debe existir y estar atendido.
 */
export const PRIVACY_EMAIL = 'ecopillco@gmail.com';

/** Ruta pública (sin sesión) donde se explica cómo eliminar la cuenta. */
export const DELETE_ACCOUNT_PATH = '/eliminar-cuenta';

/** URL absoluta que se declara en Play Console. */
export const DELETE_ACCOUNT_URL = `https://ecopillco.com${DELETE_ACCOUNT_PATH}`;

/** Enlace mailto con asunto y cuerpo precargados para la solicitud. */
export function deletionMailto(): string {
  const subject = encodeURIComponent('Eliminación de cuenta EcoPillco');
  const body = encodeURIComponent(
    'Hola, solicito la eliminación de mi cuenta de EcoPillco.\n\n'
    + 'Correo con el que me registré: \n'
    + 'Nombre completo: \n\n'
    + 'Entiendo que se eliminarán mis datos personales y que los reportes y '
    + 'registros del distrito se conservarán sin asociarse a mi nombre.',
  );
  return `mailto:${PRIVACY_EMAIL}?subject=${subject}&body=${body}`;
}

import { PRIVACY_EMAIL } from '@/constants/contact';
import { supabase } from '@/lib/supabase';

/**
 * Mensajes de la función SQL `ecopillco_delete_my_account`.
 * Nunca se muestra el error crudo de Postgres al ciudadano.
 */
function describeDeleteError(error: { message?: string; code?: string }): string {
  const message = error.message || '';
  if (/TIENE_REGISTROS/i.test(message)) {
    return `No pudimos eliminar tu cuenta automáticamente porque tiene registros operativos que la municipalidad debe conservar. Escríbenos a ${PRIVACY_EMAIL} y la eliminamos contigo.`;
  }
  if (/ADMIN_NO_AUTOELIMINABLE/i.test(message)) {
    return 'Las cuentas administrativas se eliminan desde el panel de la municipalidad, no desde la app.';
  }
  if (/SESION_REQUERIDA/i.test(message)) {
    return 'Tu sesión venció. Vuelve a iniciar sesión para eliminar tu cuenta.';
  }
  if (/could not find the function|schema cache|PGRST202/i.test(message)) {
    return `La eliminación desde la app todavía no está habilitada en el servidor. Escríbenos a ${PRIVACY_EMAIL} y la procesamos.`;
  }
  if (/failed to fetch|network request failed|fetch failed/i.test(message)) {
    return 'No pudimos comunicarnos con el servidor. Revisa tu conexión y vuelve a intentarlo.';
  }
  return `No pudimos eliminar tu cuenta. Inténtalo otra vez o escríbenos a ${PRIVACY_EMAIL}.`;
}

/**
 * Elimina la cuenta del usuario autenticado y desvincula su historial.
 * Requiere la migración `202611260002_self_delete_account.sql`.
 */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_delete_my_account');
  if (error) throw new Error(describeDeleteError(error));
}

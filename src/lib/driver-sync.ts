import { syncPendingFieldRecords } from '@/lib/field-records';
import { syncPendingSupportRequests } from '@/lib/support-requests';
import { syncPendingWasteTyping } from '@/lib/waste-typing';
import { syncPendingWeighings } from '@/lib/weighing';

/**
 * Reintenta subir a Supabase todo lo que el conductor registró sin conexión:
 * registros de campo, pesajes, tipificación de residuos y solicitudes de ayuda.
 *
 * Es idempotente: las tablas usan claves únicas o el reintento tolera el
 * duplicado, así que se puede llamar al abrir la app y al volver a primer plano.
 */
export async function syncDriverPendingData(): Promise<number> {
  const results = await Promise.allSettled([
    syncPendingFieldRecords(),
    syncPendingWeighings(),
    syncPendingWasteTyping(),
    syncPendingSupportRequests(),
  ]);
  return results.reduce((total, result) => total + (result.status === 'fulfilled' ? result.value : 0), 0);
}

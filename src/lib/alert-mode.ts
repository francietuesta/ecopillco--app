/**
 * Modo de los avisos «camión a 5 minutos».
 *
 * `local`  → la notificación se programa en el teléfono (sin servidor).
 * `remote` → el servidor envía la push con Expo Push.
 * `off`    → se desactivan los avisos de camión.
 *
 * Se configura con `EXPO_PUBLIC_TRUCK_ALERTS` al compilar/iniciar la app.
 */
export type TruckAlertMode = 'local' | 'remote' | 'off';

export const TRUCK_ALERT_MODE: TruckAlertMode = (() => {
  const value = (process.env.EXPO_PUBLIC_TRUCK_ALERTS || 'local').trim().toLowerCase();
  return value === 'remote' || value === 'off' ? value : 'local';
})();

/**
 * Publica la posición de la flota en Supabase para el panel en vivo y para que
 * el backend evalúe la geocerca. Está activo por defecto; se apaga con
 * `EXPO_PUBLIC_FLEET_LIVE=off` (por ejemplo, en una demo sin Supabase).
 *
 * No es lo mismo que `TRUCK_ALERT_MODE`: este interruptor solo controla la
 * posición en vivo, no las notificaciones de "camión a 5 minutos".
 */
export const FLEET_LIVE_ENABLED = (process.env.EXPO_PUBLIC_FLEET_LIVE || 'on')
  .trim()
  .toLowerCase() !== 'off';

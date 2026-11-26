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

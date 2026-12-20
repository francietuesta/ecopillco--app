# Avisos con sonido: pop-ups y avisos del camión (15, 10, 5 min y llegada)

La app tiene dos formas de avisar. **Por defecto está activado el modo local**,
que no necesita servidor, FCM ni APNs.

## 1. Sonido en los pop-ups

- Sonido: `assets/sounds/notification.wav`.
- Reproductor: `src/lib/notification-sound.ts` (`expo-audio`).
- Se ejecuta cuando aparece el pop-up de campañas
  (`src/components/ui/campaign-popup.tsx`).
- En web el navegador puede bloquear el primer audio hasta que la persona haga
  clic o toque la página.

## 2. Avisos del camión en modo local (activo)

Archivo: `src/lib/local-truck-alerts.ts`.

Funcionamiento:

1. El vecino guarda su domicilio en **Mi domicilio y reportes**.
2. Mientras la app está abierta, se calcula la distancia que falta para que el
   camión de su ruta pase por el domicilio (usando la simulación de 20 km/h).
3. La app programa **notificaciones locales** en el teléfono con sonido del
   sistema: cuando el camión está a 15, 10 y 5 minutos, cuando llega y con el
   aviso **«¿Cómo fue la recolección?»** 1 minuto y 5 minutos después de que
   el camión se fue del domicilio.
4. El sistema operativo las muestra **aunque la app quede bloqueada o cerrada**.
   No depende de Supabase, FCM ni APNs.
5. Al tocar los avisos de proximidad se abre el mapa en vivo; al tocar la
   llegada o los recordatorios se abre **Calificar el servicio**.
6. Con la app abierta, el modal **«¿Cómo fue la recolección?»** aparece
   automáticamente 1 minuto y 5 minutos después de que el camión se fue.

Límites del modo local:

- La app debe haber estado abierta al menos una vez para programar los avisos.
- Si el vecino desinstala la app, se borra la programación.
- La simulación se reinicia al reabrir la app, así que los avisos son una
  estimación de la simulación, no un GPS municipal real.
- Cada etapa se envía como máximo una vez por ruta cada 30 minutos.

Para probarlo en Expo Go:

```bash
npx expo start
```

Abre la app como ciudadano, guarda un domicilio y usa el botón **“Probar aviso
de camión”** en la tarjeta de tu domicilio para verificar el sonido y el permiso
de inmediato. El aviso automático se programa cuando el camión de tu ruta se
acerca.

## 3. Modo push real (opcional)

Para que el servidor envíe las cuatro push (15, 10, 5 minutos y llegada) por
Expo Push Service —y lleguen aunque la app esté bloqueada, cerrada o el
teléfono haya reiniciado— cambia la variable de entorno antes de compilar:

```env
EXPO_PUBLIC_TRUCK_ALERTS=remote
```

En ese modo se necesitan los pasos de infraestructura:

1. Aplicar `supabase/migrations/202611260006_truck_push_alerts.sql`,
   `supabase/migrations/202612190006_truck_push_stages.sql` y
   `supabase/migrations/202612190007_rating_followups.sql` en el SQL Editor.
2. Desplegar `supabase/functions/notificar-camion-cerca` en el servidor.
3. Programar `supabase/schedules/camion-cerca.sql` (cron cada minuto).
4. Configurar credenciales FCM V1 (Android) y APNs (iOS) en Expo/EAS.
5. Recompilar con `npx expo prebuild --clean` y una build de desarrollo.

Archivos del modo remoto:

| Archivo | Función |
| --- | --- |
| `supabase/migrations/202611260006_truck_push_alerts.sql` | Tablas `push_tokens`, `ubicaciones_hogar`, `posiciones_flota`, `alertas_camion`. |
| `supabase/migrations/202612190006_truck_push_stages.sql` | Columna `etapa` en `alertas_camion` para no duplicar los avisos. |
| `supabase/migrations/202612190007_rating_followups.sql` | Etapas `calificar_1min` y `calificar_5min` para los recordatorios. |
| `src/lib/push-notifications.ts` | Permisos, canal Android, token Expo y navegación al tocar. |
| `supabase/functions/notificar-camion-cerca/index.ts` | Cálculo de ETA y envío de las 4 etapas por Expo Push Service. |
| `supabase/schedules/camion-cerca.sql` | Cron con `pg_cron` + `pg_net`. |
| `src/lib/home-address.ts` | Sincroniza el domicilio con Supabase. |
| `src/lib/simulation.tsx` | Publica posiciones de la flota en `posiciones_flota`. |

Para desactivar cualquier aviso de camión:

```env
EXPO_PUBLIC_TRUCK_ALERTS=off
```

# Push operativo: avisos masivos y alertas de geocerca

Además del aviso "camión a 5 minutos", la app puede enviar push para:

- **Avisos masivos** creados en `notificaciones`.
- **Alertas automáticas de geocerca** creadas por el backend.

El token Expo se registra al iniciar sesión, para cualquier rol interno o
ciudadano. El modo `EXPO_PUBLIC_TRUCK_ALERTS` ya no controla este registro; solo
controla el aviso de proximidad del camión.

## 1. Aplicar la migración

Ejecutar en el SQL Editor:

```
supabase/migrations/202611290003_supervisor_dispatch_points.sql
```

Agrega:

- `notificaciones.push_enviado_en`
- `alertas_geocerca.notificado_en`
- el rol `supervisor`, permisos y puntos de reciclaje
- las políticas de despacho y supervisión

## 2. Desplegar las Edge Functions

```bash
supabase functions deploy notificar-aviso
supabase functions deploy notificar-alertas-geocerca
```

Secretos que ya usa `notificar-camion-cerca`:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `EXPO_ACCESS_TOKEN` (opcional, si activaste seguridad de Expo Push)

## 3. Programar los cron

Ejecutar `supabase/schedules/push-operativo.sql` en el SQL Editor. Usa la misma
service role guardada en Vault como `ecopillco_service_role`.

Deja dos trabajos cada minuto:

- `ecopillco-avisos-push`
- `ecopillco-alertas-geocerca-push`

## 4. Cómo funciona

```
Aviso masivo insertado
        ↓
notificar-aviso (cron)
        ↓
push_tokens por audiencia
        ↓
Expo Push → FCM/APNs
```

```
Posición fuera de geocerca
        ↓
alertas_geocerca (trigger)
        ↓
notificar-alertas-geocerca (cron)
        ↓
push_tokens de administradores y supervisores
```

## 5. Verificar

```sql
select id, titulo, push_enviado_en from public.notificaciones order by created_at desc limit 10;
select id, ruta_id, estado, notificado_en from public.alertas_geocerca order by detectada_en desc limit 10;
select jobname, schedule, active from cron.job
where jobname in ('ecopillco-avisos-push', 'ecopillco-alertas-geocerca-push');
```

Si el aviso se crea pero no llega la push:

- confirmar que el usuario tiene un token activo en `push_tokens`;
- revisar los logs de la Edge Function en Supabase;
- confirmar que la app se abrió al menos una vez después de iniciar sesión para registrar el token.

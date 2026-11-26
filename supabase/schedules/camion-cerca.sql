-- Programación del aviso «camión a 5 minutos».
--
-- Ejecuta este archivo DESPUÉS de desplegar la Edge Function
-- `notificar-camion-cerca`. No lo incluyas en las migraciones automáticas:
-- necesita la URL pública del proyecto y la service role key del servidor.
--
-- Requisitos: extensiones pg_cron y pg_net habilitadas en Supabase
-- (Dashboard → Database → Extensions). En Supabase alojado ya vienen instaladas.
--
-- IMPORTANTE: no escribas la service role key directamente en el repositorio.
-- Guárdala en Supabase Vault y el cron la lee desde ahí.

-- 1) Guarda la service role key en Vault (ejecuta una sola vez, con tu clave).
-- select vault.create_secret(
--   '<SERVICE_ROLE_KEY>',
--   'ecopillco_service_role',
--   'Clave usada por el cron para invocar notificar-camion-cerca'
-- );

-- 2) Reemplaza la URL por la de tu proyecto. En este repositorio el host es
--    https://supabase.ecopillco.com, así que la función queda en:
--    https://supabase.ecopillco.com/functions/v1/notificar-camion-cerca

-- 3) Reemplaza cualquier programación anterior y crea la nueva (cada minuto).
select cron.unschedule('ecopillco-camion-cerca')
where exists (select 1 from cron.job where jobname = 'ecopillco-camion-cerca');

select cron.schedule(
  'ecopillco-camion-cerca',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://supabase.ecopillco.com/functions/v1/notificar-camion-cerca',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(
        (select decrypted_secret from vault.decrypted_secrets
          where name = 'ecopillco_service_role'),
        ''
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
  $cron$
);

-- Verificación:
-- select jobid, jobname, schedule, active from cron.job where jobname = 'ecopillco-camion-cerca';
-- select id, usuario_id, ruta_id, distancia_m, eta_segundos, enviada_en
--   from public.alertas_camion order by enviada_en desc limit 20;

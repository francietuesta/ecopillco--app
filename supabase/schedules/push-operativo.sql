-- Push operativo: avisos masivos y alertas de geocerca.
--
-- Ejecuta este archivo DESPUÉS de desplegar las Edge Functions
-- `notificar-aviso` y `notificar-alertas-geocerca`.
--
-- Requisitos: pg_cron y pg_net habilitados, y la service role key guardada en
-- Vault con el nombre `ecopillco_service_role` (mismo secreto que usa
-- `camion-cerca.sql`).
--
-- Reemplaza la URL por la de tu proyecto si el host cambia.

-- Avisos masivos: cada minuto revisa notificaciones sin push.
select cron.unschedule('ecopillco-avisos-push')
where exists (select 1 from cron.job where jobname = 'ecopillco-avisos-push');

select cron.schedule(
  'ecopillco-avisos-push',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://supabase.ecopillco.com/functions/v1/notificar-aviso',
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

-- Alertas de geocerca: cada minuto revisa desvíos abiertos sin push.
select cron.unschedule('ecopillco-alertas-geocerca-push')
where exists (select 1 from cron.job where jobname = 'ecopillco-alertas-geocerca-push');

select cron.schedule(
  'ecopillco-alertas-geocerca-push',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://supabase.ecopillco.com/functions/v1/notificar-alertas-geocerca',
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
-- select jobid, jobname, schedule, active from cron.job
--   where jobname in ('ecopillco-avisos-push', 'ecopillco-alertas-geocerca-push');

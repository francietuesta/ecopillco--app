-- Módulo 4 · Frecuencias configurables de los pop-ups.
-- Apply after 202611180010_module_four_campaign_popups.sql.
-- This file is idempotent: it can be re-run safely.
--
-- Adds the "every N minutes" frequency and the new administrator options:
--   apertura  -> every time the citizen opens the app (default)
--   diaria    -> once per calendar day
--   intervalo -> every N minutes (intervalo_minutos)
--   semanal   -> once every 7 days
--   unica     -> only once per citizen
-- Legacy rows with 'sesion' are migrated to 'apertura'.

begin;

alter table public.campanas_popup
  add column if not exists intervalo_minutos integer not null default 60;

alter table public.campanas_popup drop constraint if exists campanas_popup_intervalo_rango;
alter table public.campanas_popup add constraint campanas_popup_intervalo_rango
  check (intervalo_minutos between 1 and 10080);

-- The original table created an inline check whose automatic name survives the
-- named constraint, so both must be dropped before accepting new values.
alter table public.campanas_popup drop constraint if exists campanas_popup_frecuencia_check;
alter table public.campanas_popup drop constraint if exists campanas_popup_frecuencia_valida;

update public.campanas_popup
set frecuencia = 'apertura'
where frecuencia in ('sesion', 'session', 'cada_sesion');

alter table public.campanas_popup add constraint campanas_popup_frecuencia_valida
  check (frecuencia in ('apertura', 'diaria', 'intervalo', 'semanal', 'unica'));

-- The seeded welcome campaigns should be visible on every app start.
update public.campanas_popup
set frecuencia = 'apertura'
where id in (
  '44444444-4444-4444-8444-444444444401',
  '44444444-4444-4444-8444-444444444402'
);

notify pgrst, 'reload schema';
commit;

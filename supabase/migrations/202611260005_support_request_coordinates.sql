-- Centro de ayuda · coordenadas del punto reportado.
-- Apply after 202611260004_citizen_complete_report.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- El conductor puede adjuntar la ubicación exacta (latitud/longitud) del punto
-- que reporta desde el Centro de ayuda, escribiéndola o tomándola con el GPS.
-- Las solicitudes que no necesitan ubicación dejan ambas columnas en null.

begin;

alter table public.solicitudes_ayuda
  add column if not exists latitud double precision;

alter table public.solicitudes_ayuda
  add column if not exists longitud double precision;

alter table public.solicitudes_ayuda
  drop constraint if exists solicitudes_ayuda_latitud_check;
alter table public.solicitudes_ayuda
  add constraint solicitudes_ayuda_latitud_check
  check (latitud is null or latitud between -90 and 90);

alter table public.solicitudes_ayuda
  drop constraint if exists solicitudes_ayuda_longitud_check;
alter table public.solicitudes_ayuda
  add constraint solicitudes_ayuda_longitud_check
  check (longitud is null or longitud between -180 and 180);

comment on column public.solicitudes_ayuda.latitud is
  'Latitud del punto reportado en la solicitud de ayuda (opcional).';
comment on column public.solicitudes_ayuda.longitud is
  'Longitud del punto reportado en la solicitud de ayuda (opcional).';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

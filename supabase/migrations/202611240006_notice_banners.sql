-- Módulo 7 · Avisos masivos también como banner en la app del ciudadano.
-- Apply after 202611240005_audience_split.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `banner` indica que el aviso se muestra además como una franja discreta en
-- una pantalla de la app del ciudadano. `banner_ubicacion` elige la pantalla:
-- inicio, cronograma, novedades, beneficios o servicios.

begin;

alter table public.notificaciones
  add column if not exists banner boolean not null default false;

alter table public.notificaciones
  add column if not exists banner_ubicacion text;

alter table public.notificaciones drop constraint if exists notificaciones_banner_ubicacion_check;
alter table public.notificaciones drop constraint if exists notificaciones_banner_ubicacion_valida;
alter table public.notificaciones add constraint notificaciones_banner_ubicacion_valida
  check (
    banner_ubicacion is null
    or banner_ubicacion in ('inicio', 'cronograma', 'novedades', 'beneficios', 'servicios')
  );

alter table public.notificaciones drop constraint if exists notificaciones_banner_completo;
alter table public.notificaciones add constraint notificaciones_banner_completo
  check (banner = false or banner_ubicacion is not null);

create index if not exists notificaciones_banner_idx
  on public.notificaciones (banner, banner_ubicacion, fecha_enviado desc)
  where banner;

comment on column public.notificaciones.banner is
  'True cuando el aviso también se muestra como banner en la app del ciudadano.';

comment on column public.notificaciones.banner_ubicacion is
  'Pantalla donde aparece el banner: inicio, cronograma, novedades, beneficios o servicios.';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

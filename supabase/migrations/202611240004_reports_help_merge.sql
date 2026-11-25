-- Reportes y Centro de ayuda · una sola bandeja en el panel municipal.
-- Apply after 202611240003_support_request_photo.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- 1. `solicitudes_ayuda.rol` indica si la solicitud la escribió un ciudadano o
--    un conductor, para separar la bandeja en "Reportes de ciudadanos" y
--    "Reportes de conductores".
-- 2. `registros_campo.atendido` permite marcar como resuelta (o reabrir) una
--    incidencia reportada por un conductor en su jornada.

begin;

alter table public.solicitudes_ayuda
  add column if not exists rol text not null default 'ciudadano';

alter table public.solicitudes_ayuda
  drop constraint if exists solicitudes_ayuda_rol_check;
alter table public.solicitudes_ayuda
  add constraint solicitudes_ayuda_rol_check
  check (rol in ('ciudadano', 'conductor'));

comment on column public.solicitudes_ayuda.rol is
  'Autor de la solicitud: ciudadano o conductor. Las filas antiguas se asumen ciudadano.';

alter table public.registros_campo
  add column if not exists atendido boolean not null default false;

comment on column public.registros_campo.atendido is
  'True cuando el panel administrativo ya atendió la incidencia reportada por el conductor.';

-- Los administradores pueden marcar las incidencias como atendidas o reabrirlas.
revoke update on public.registros_campo from authenticated;
grant update (atendido) on public.registros_campo to authenticated;

drop policy if exists ecopillco_resolve_field_records on public.registros_campo;
create policy ecopillco_resolve_field_records on public.registros_campo for update
  to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

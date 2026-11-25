-- Módulo 3 · Ayudantes de la cuadrilla.
-- Apply after 202611180009_module_three_route_assignments.sql.
-- This file is idempotent: it can be re-run safely.
--
-- The admin panel now registers the driver plus up to six helpers for each
-- crew. The public view also exposes them so the driver app can show the team.

begin;

alter table public.asignaciones_rutas
  add column if not exists ayudantes text[] not null default array[]::text[];

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_ayudantes_cantidad;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_ayudantes_cantidad
  check (cardinality(ayudantes) <= 6);

create or replace view public.cronograma_distrital
with (security_invoker = true) as
select
  id, ruta_id, ruta_nombre, zona, sector, servicio, dias, turno,
  hora_inicio, hora_fin, cuadrilla,
  case when btrim(conductor_nombre) = '' then null else conductor_nombre end as conductor_nombre,
  notas, activa, updated_at, ayudantes
from public.asignaciones_rutas
where activa;

revoke all on public.cronograma_distrital from anon, authenticated;
grant select on public.cronograma_distrital to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- Reportes de incidentes del equipo de recolección.
-- Apply after 202611200012_support_requests.sql,
-- 202611240003_support_request_photo.sql, 202611240004_reports_help_merge.sql
-- and 202611260005_support_request_coordinates.sql. Idempotente.
--
-- Los conductores registran incidentes en `solicitudes_ayuda` con rol
-- 'conductor'. El panel administrativo ya los lee con su política de admin.
-- Esta función expone una versión pública y limitada (sin contacto ni datos
-- internos) para que la app del ciudadano pueda mostrar los incidentes de la
-- jornada de recolección.

begin;

create or replace function public.ecopillco_driver_incidents()
returns table (
  id uuid,
  nombre text,
  categoria text,
  mensaje text,
  imagen_url text,
  latitud double precision,
  longitud double precision,
  estado text,
  respuesta text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (to_jsonb(s)->>'id')::uuid as id,
    coalesce(nullif(btrim(to_jsonb(s)->>'nombre'), ''), 'Equipo de recolección') as nombre,
    coalesce(to_jsonb(s)->>'categoria', 'otro') as categoria,
    coalesce(to_jsonb(s)->>'mensaje', '') as mensaje,
    coalesce(to_jsonb(s)->>'imagen_url', '') as imagen_url,
    nullif(to_jsonb(s)->>'latitud', '')::double precision as latitud,
    nullif(to_jsonb(s)->>'longitud', '')::double precision as longitud,
    coalesce(to_jsonb(s)->>'estado', 'pendiente') as estado,
    coalesce(to_jsonb(s)->>'respuesta', '') as respuesta,
    coalesce((to_jsonb(s)->>'created_at')::timestamptz, now()) as created_at
  from public.solicitudes_ayuda s
  where to_jsonb(s)->>'rol' = 'conductor'
  order by coalesce((to_jsonb(s)->>'created_at')::timestamptz, now()) desc
  limit 200;
$$;

revoke all on function public.ecopillco_driver_incidents() from public, anon;
grant execute on function public.ecopillco_driver_incidents() to authenticated;

comment on function public.ecopillco_driver_incidents() is
  'Incidentes reportados por conductores, visibles para ciudadanos y panel administrativo. No expone contacto ni usuario_id.';

notify pgrst, 'reload schema';
commit;

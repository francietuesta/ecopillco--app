-- Reportes de incidentes del conductor visibles en el mapa ciudadano · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Idempotente: se puede volver a ejecutar.
--
-- Crea la función pública (solo usuarios autenticados) que lee las alertas de
-- conductores guardadas en `solicitudes_ayuda` para dibujarlas en el mapa del
-- ciudadano. Sin esta función, los reportes del conductor no aparecen en el mapa.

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

notify pgrst, 'reload schema';
commit;

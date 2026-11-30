-- EcoPillco — Crear solo la función de permisos.
-- Ejecutar este bloque completo. No tiene begin/commit: si algo falla,
-- las sentencias anteriores igual quedan guardadas.

alter table public.usuarios
  add column if not exists permisos text[] not null default '{}'::text[];

create or replace function public.ecopillco_has_permission(p_permiso text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when exists (
      select 1
      from public.usuarios
      where id = auth.uid()
        and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo')
    ) then true
    else exists (
      select 1
      from public.usuarios u
      where u.id = auth.uid()
        and coalesce(p_permiso, '') = any (
          case
            when cardinality(coalesce(u.permisos, '{}'::text[])) > 0 then u.permisos
            when lower(btrim(u.rol::text)) = 'supervisor' then array[
              'monitoreo', 'programacion', 'reportes', 'equipo',
              'exportaciones', 'avisos', 'puntos'
            ]::text[]
            when lower(btrim(u.rol::text)) = 'conductor' then array['campo', 'gps']::text[]
            else array['ciudadano']::text[]
          end
        )
    )
  end;
$$;

revoke all on function public.ecopillco_has_permission(text) from public, anon;
grant execute on function public.ecopillco_has_permission(text) to authenticated;

create or replace function public.ecopillco_is_supervisor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and lower(btrim(rol::text)) = 'supervisor'
  );
$$;
revoke all on function public.ecopillco_is_supervisor() from public, anon;
grant execute on function public.ecopillco_is_supervisor() to authenticated;

create or replace function public.ecopillco_is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo', 'supervisor')
  );
$$;
revoke all on function public.ecopillco_is_manager() from public, anon;
grant execute on function public.ecopillco_is_manager() to authenticated;

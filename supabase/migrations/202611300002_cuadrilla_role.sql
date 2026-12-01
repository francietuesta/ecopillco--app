-- EcoPillco — Rol Cuadrilla.
-- La cuadrilla reutiliza la interfaz del conductor.
-- Es idempotente.

begin;

do $$
begin
  execute 'alter table public.usuarios drop constraint if exists usuarios_rol_check';
  execute $sql$
    alter table public.usuarios add constraint usuarios_rol_check
      check (lower(btrim(rol::text)) in ('ciudadano', 'conductor', 'cuadrilla', 'administrativo', 'supervisor'))
  $sql$;
exception when others then
  raise notice 'No se pudo reemplazar usuarios_rol_check: %', sqlerrm;
end $$;

create or replace function public.ecopillco_normalize_role(p_rol text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(btrim(coalesce(p_rol, '')))
    when 'admin' then 'administrativo'
    when 'administrador' then 'administrativo'
    when 'administrativo' then 'administrativo'
    when 'supervisor' then 'supervisor'
    when 'supervisora' then 'supervisor'
    when 'cuadrilla' then 'cuadrilla'
    when 'cuadrillero' then 'cuadrilla'
    when 'cuadrilleros' then 'cuadrilla'
    when 'conductor' then 'conductor'
    when 'recolector' then 'conductor'
    when 'ciudadano' then 'ciudadano'
    else null
  end;
$$;
revoke all on function public.ecopillco_normalize_role(text) from public, anon, authenticated;

create or replace function public.ecopillco_role_permissions(p_rol text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case public.ecopillco_normalize_role(p_rol)
    when 'administrativo' then array[
      'monitoreo', 'programacion', 'reportes', 'usuarios', 'campanas',
      'segregacion', 'equipo', 'exportaciones', 'avisos', 'puntos'
    ]::text[]
    when 'supervisor' then array[
      'monitoreo', 'programacion', 'reportes', 'equipo',
      'exportaciones', 'avisos', 'puntos'
    ]::text[]
    when 'conductor' then array['campo', 'gps']::text[]
    when 'cuadrilla' then array['campo', 'gps']::text[]
    else array['ciudadano']::text[]
  end;
$$;
revoke all on function public.ecopillco_role_permissions(text) from public, anon, authenticated;

create or replace function public.ecopillco_is_field_operator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and lower(btrim(rol::text)) in ('conductor', 'cuadrilla', 'admin', 'administrador', 'administrativo')
  );
$$;
revoke all on function public.ecopillco_is_field_operator() from public, anon;
grant execute on function public.ecopillco_is_field_operator() to authenticated;

-- Las cuentas nuevas de cuadrilla reciben permisos de campo.
update public.usuarios
   set permisos = public.ecopillco_role_permissions(rol::text)
 where lower(btrim(rol::text)) = 'cuadrilla'
   and (permisos is null or cardinality(permisos) = 0);

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

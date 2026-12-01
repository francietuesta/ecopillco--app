-- EcoPillco - Cuadrillas con acceso propio y aviso dirigido al despacho.
-- Pegar completo en Supabase SQL Editor y pulsar Run.

-- ============================================================
-- 202611300002_cuadrilla_role.sql
-- ============================================================
-- EcoPillco — Rol Cuadrilla.
-- La cuadrilla reutiliza la interfaz del conductor.
-- Es idempotente.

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


-- ============================================================
-- 202611300003_dispatch_targeted_notification.sql
-- ============================================================
-- EcoPillco — Aviso de despacho dirigido a una cuadrilla concreta.
-- Agrega el destino por usuario a las notificaciones y una RPC para listar
-- cuentas de conductor/cuadrilla desde el panel.

alter table public.notificaciones
  add column if not exists usuario_id uuid references auth.users (id) on delete cascade;

alter table public.reportes
  add column if not exists asignado_usuario_id uuid references auth.users (id) on delete set null;

create index if not exists notificaciones_usuario_destino_idx
  on public.notificaciones (usuario_id, created_at desc)
  where usuario_id is not null;

-- Lectura: avisos públicos (usuario_id nulo) para todos; los dirigidos solo
-- para su destinatario; los administradores/supervisores ven todo.
drop policy if exists ecopillco_read_notifications on public.notificaciones;
create policy ecopillco_read_notifications on public.notificaciones
  for select to anon, authenticated
  using (
    usuario_id is null
    or (
      auth.uid() is not null
      and (
        usuario_id = auth.uid()
        or public.ecopillco_has_permission('avisos')
      )
    )
  );

create or replace function public.ecopillco_field_accounts()
returns table (id uuid, nombre text, rol text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.nombre, u.rol::text
  from public.usuarios u
  where lower(btrim(u.rol::text)) in ('conductor', 'cuadrilla')
    and coalesce(u.activo, true)
    and public.ecopillco_has_permission('reportes')
  order by u.nombre;
$$;
revoke all on function public.ecopillco_field_accounts() from public, anon;
grant execute on function public.ecopillco_field_accounts() to authenticated;

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';

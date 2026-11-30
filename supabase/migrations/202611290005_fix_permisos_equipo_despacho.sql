-- EcoPillco — Corrección de permisos, equipo, despacho y puntos.
-- Este bloque es independiente de la migración 003 y es idempotente.
-- Úsalo si la 003 no quedó aplicada o falló a mitad.

begin;

/* ------------------------- 1. Rol y permisos ----------------------------- */

do $$
begin
  execute 'alter table public.usuarios drop constraint if exists usuarios_rol_check';
  execute $sql$
    alter table public.usuarios add constraint usuarios_rol_check
      check (lower(btrim(rol::text)) in ('ciudadano', 'conductor', 'administrativo', 'supervisor'))
  $sql$;
exception when others then
  raise notice 'No se pudo reemplazar usuarios_rol_check: %', sqlerrm;
end $$;

alter table public.usuarios
  add column if not exists permisos text[] not null default '{}'::text[];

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
    when 'conductor' then 'conductor'
    when 'recolector' then 'conductor'
    when 'ciudadano' then 'ciudadano'
    else null
  end;
$$;
revoke all on function public.ecopillco_normalize_role(text) from public, anon, authenticated;

create or replace function public.ecopillco_all_permissions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'monitoreo', 'programacion', 'reportes', 'usuarios', 'campanas',
    'segregacion', 'equipo', 'exportaciones', 'avisos', 'puntos'
  ]::text[];
$$;
revoke all on function public.ecopillco_all_permissions() from public, anon, authenticated;

create or replace function public.ecopillco_role_permissions(p_rol text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case public.ecopillco_normalize_role(p_rol)
    when 'administrativo' then public.ecopillco_all_permissions()
    when 'supervisor' then array[
      'monitoreo', 'programacion', 'reportes', 'equipo',
      'exportaciones', 'avisos', 'puntos'
    ]::text[]
    when 'conductor' then array['campo', 'gps']::text[]
    else array['ciudadano']::text[]
  end;
$$;
revoke all on function public.ecopillco_role_permissions(text) from public, anon, authenticated;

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
  select public.ecopillco_is_admin() or public.ecopillco_is_supervisor();
$$;
revoke all on function public.ecopillco_is_manager() from public, anon;
grant execute on function public.ecopillco_is_manager() to authenticated;

create or replace function public.ecopillco_has_permission(p_permiso text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when public.ecopillco_is_admin() then true
    else exists (
      select 1
      from public.usuarios u
      where u.id = auth.uid()
        and coalesce(p_permiso, '') = any (
          coalesce(u.permisos, public.ecopillco_role_permissions(u.rol::text))
        )
    )
  end;
$$;
revoke all on function public.ecopillco_has_permission(text) from public, anon;
grant execute on function public.ecopillco_has_permission(text) to authenticated;

create or replace function public.ecopillco_admin_set_permissions(p_user_id uuid, p_permisos text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean text[];
begin
  if not public.ecopillco_is_admin() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct item), '{}'::text[])
    into v_clean
    from unnest(coalesce(p_permisos, '{}'::text[])) as item
   where item = any (public.ecopillco_all_permissions());

  update public.usuarios set permisos = v_clean where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;
end;
$$;
revoke all on function public.ecopillco_admin_set_permissions(uuid, text[]) from public, anon;
grant execute on function public.ecopillco_admin_set_permissions(uuid, text[]) to authenticated;

create or replace function public.ecopillco_sync_role_permissions()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.permisos is null or cardinality(new.permisos) = 0 then
      new.permisos := public.ecopillco_role_permissions(new.rol::text);
    end if;
  elsif new.rol is distinct from old.rol then
    new.permisos := public.ecopillco_role_permissions(new.rol::text);
  end if;
  return new;
end;
$$;
revoke all on function public.ecopillco_sync_role_permissions() from public, anon, authenticated;

drop trigger if exists ecopillco_sync_role_permissions on public.usuarios;
create trigger ecopillco_sync_role_permissions
  before insert or update of rol, permisos on public.usuarios
  for each row execute function public.ecopillco_sync_role_permissions();

update public.usuarios
   set permisos = public.ecopillco_role_permissions(rol::text)
 where permisos is null or cardinality(permisos) = 0;

/* ------------------------- 2. Equipo operativo --------------------------- */

create table if not exists public.equipo_operativo (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  celular text not null default '',
  vehiculo text not null default '',
  rol text not null default 'titular'
    check (rol in ('titular', 'auxiliar', 'titular_auxiliar')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.equipo_operativo enable row level security;
revoke all on public.equipo_operativo from anon, authenticated;
grant select, insert, update, delete on public.equipo_operativo to authenticated;

drop policy if exists ecopillco_read_equipo_operativo on public.equipo_operativo;
create policy ecopillco_read_equipo_operativo on public.equipo_operativo
  for select to authenticated
  using (true);

drop policy if exists ecopillco_manage_equipo_operativo on public.equipo_operativo;
create policy ecopillco_manage_equipo_operativo on public.equipo_operativo
  for all to authenticated
  using (public.ecopillco_has_permission('equipo'))
  with check (public.ecopillco_has_permission('equipo'));

/* ------------------------ 3. Despacho de reportes ------------------------ */

alter table public.reportes
  add column if not exists urgencia text not null default 'media',
  add column if not exists cuadrilla text not null default '',
  add column if not exists vehiculo text not null default '',
  add column if not exists asignado_a text not null default '',
  add column if not exists despachado_en timestamptz,
  add column if not exists despachado_por uuid references auth.users (id) on delete set null,
  add column if not exists nota_despacho text not null default '';

alter table public.reportes drop constraint if exists reportes_urgencia_check;
alter table public.reportes add constraint reportes_urgencia_check
  check (urgencia in ('alta', 'media', 'baja'));

drop policy if exists ecopillco_manage_reports on public.reportes;
create policy ecopillco_manage_reports on public.reportes
  for update to authenticated
  using (public.ecopillco_has_permission('reportes'))
  with check (public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_report_update_guard on public.reportes;
create policy ecopillco_report_update_guard on public.reportes as restrictive
  for update to authenticated
  using (
    public.ecopillco_has_permission('reportes')
    or (usuario_id = auth.uid() and estado = 'pendiente')
  )
  with check (
    public.ecopillco_has_permission('reportes')
    or (usuario_id = auth.uid() and estado = 'pendiente')
  );

/* --------------------- 4. Puntos de recolección -------------------------- */

create table if not exists public.puntos_recoleccion (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo text not null default 'reciclaje'
    check (tipo in ('reciclaje', 'acopio', 'contenedor', 'punto_critico', 'otro')),
  latitud double precision not null,
  longitud double precision not null,
  sector text not null default '',
  horario text not null default '',
  descripcion text not null default '',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint puntos_recoleccion_lat_check check (latitud between -90 and 90),
  constraint puntos_recoleccion_lng_check check (longitud between -180 and 180),
  constraint puntos_recoleccion_nombre_len check (char_length(btrim(nombre)) between 3 and 120)
);

alter table public.puntos_recoleccion enable row level security;
revoke all on public.puntos_recoleccion from anon, authenticated;
grant select on public.puntos_recoleccion to anon, authenticated;
grant insert, update, delete on public.puntos_recoleccion to authenticated;

drop policy if exists ecopillco_read_puntos on public.puntos_recoleccion;
create policy ecopillco_read_puntos on public.puntos_recoleccion
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_puntos on public.puntos_recoleccion;
create policy ecopillco_manage_puntos on public.puntos_recoleccion
  for all to authenticated
  using (public.ecopillco_has_permission('puntos'))
  with check (public.ecopillco_has_permission('puntos'));

/* ------------------- 5. Geocercas y alertas ------------------------------ */

drop policy if exists ecopillco_manage_geocercas on public.geocercas_rutas;
create policy ecopillco_manage_geocercas on public.geocercas_rutas
  for all to authenticated
  using (public.ecopillco_has_permission('monitoreo'))
  with check (public.ecopillco_has_permission('monitoreo'));

drop policy if exists ecopillco_resolve_geofence_alerts on public.alertas_geocerca;
create policy ecopillco_resolve_geofence_alerts on public.alertas_geocerca
  for update to authenticated
  using (public.ecopillco_has_permission('monitoreo'))
  with check (public.ecopillco_has_permission('monitoreo'));

do $$
begin
  if to_regclass('public.alertas_geocerca') is not null then
    execute 'alter table public.alertas_geocerca add column if not exists notificado_en timestamptz';
  end if;
  if to_regclass('public.notificaciones') is not null then
    execute 'alter table public.notificaciones add column if not exists push_enviado_en timestamptz';
  end if;
end $$;

/* ------------------- 6. Programación para supervisores ------------------- */

drop policy if exists ecopillco_manage_route_assignments on public.asignaciones_rutas;
create policy ecopillco_manage_route_assignments on public.asignaciones_rutas
  for all to authenticated
  using (public.ecopillco_has_permission('programacion'))
  with check (public.ecopillco_has_permission('programacion'));

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

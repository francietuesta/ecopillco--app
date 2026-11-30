-- Módulo 6 + Módulo 5 — Supervisores, permisos, despacho y puntos de reciclaje.
-- Apply after 202611290002_realtime_geofence_alerts.sql.
-- Este archivo es idempotente.

begin;

/* ------------------------- 1. Rol supervisor ----------------------------- */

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

alter table public.usuarios
  add column if not exists permisos text[] not null default '{}'::text[];

-- El rol nuevo conserva el acceso mínimo; el administrador puede ajustarlo
-- después desde Usuarios y Roles.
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

-- Rellena las cuentas existentes con los permisos de su rol.
update public.usuarios
   set permisos = public.ecopillco_role_permissions(rol::text)
 where permisos is null or cardinality(permisos) = 0;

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
      and coalesce(activo, true)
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
        and coalesce(u.activo, true)
        and coalesce(p_permiso, '') = any (
          coalesce(u.permisos, public.ecopillco_role_permissions(u.rol::text))
        )
    )
  end;
$$;
revoke all on function public.ecopillco_has_permission(text) from public, anon;
grant execute on function public.ecopillco_has_permission(text) to authenticated;

-- Solo el administrador puede cambiar la matriz de permisos de un usuario.
create or replace function public.ecopillco_admin_set_permissions(p_user_id uuid, p_permisos text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean text[];
begin
  perform public.ecopillco_admin_guard();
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

/* ------------------- 2. Columnas de despacho y push ---------------------- */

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

alter table if exists public.notificaciones
  add column if not exists push_enviado_en timestamptz;

alter table public.alertas_geocerca
  add column if not exists notificado_en timestamptz;

do $$
begin
  if to_regclass('public.notificaciones') is not null then
    execute 'create index if not exists notificaciones_push_pendiente_idx
      on public.notificaciones (created_at)
      where push_enviado_en is null';
  end if;
end $$;

create index if not exists alertas_geocerca_push_pendiente_idx
  on public.alertas_geocerca (detectada_en)
  where notificado_en is null;

/* ---------------------- 3. Puntos de recolección ------------------------- */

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

create index if not exists puntos_recoleccion_activo_idx
  on public.puntos_recoleccion (activo, tipo);

create or replace function public.ecopillco_touch_punto()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_punto() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_punto on public.puntos_recoleccion;
create trigger ecopillco_touch_punto
  before update on public.puntos_recoleccion
  for each row execute function public.ecopillco_touch_punto();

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

insert into public.puntos_recoleccion
  (id, nombre, tipo, latitud, longitud, sector, horario, descripcion, activo)
values
  ('55555555-5555-4555-8555-555555555501',
   'Punto de segregación · Universitaria', 'reciclaje',
   -9.9599, -76.2475, 'Pillcomarca centro',
   'Lunes a sábado, 07:00–13:00',
   'Punto de acopio de plástico, papel, cartón, vidrio y metales.', true),
  ('55555555-5555-4555-8555-555555555502',
   'Punto de segregación · Juan Velasco', 'reciclaje',
   -9.9600, -76.2440, 'Pillcomarca centro',
   'Lunes a sábado, 07:00–13:00',
   'Punto frecuente de recolección de residuos aprovechables.', true)
on conflict (id) do nothing;

/* ------------------------ 4. Políticas operativas ------------------------ */

-- Reportes: validar, despachar y cambiar estado.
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

-- Alertas de geocerca.
drop policy if exists ecopillco_resolve_geofence_alerts on public.alertas_geocerca;
create policy ecopillco_resolve_geofence_alerts on public.alertas_geocerca
  for update to authenticated
  using (public.ecopillco_has_permission('monitoreo'))
  with check (public.ecopillco_has_permission('monitoreo'));

-- Programación de rutas.
drop policy if exists ecopillco_manage_route_assignments on public.asignaciones_rutas;
create policy ecopillco_manage_route_assignments on public.asignaciones_rutas
  for all to authenticated
  using (public.ecopillco_has_permission('programacion'))
  with check (public.ecopillco_has_permission('programacion'));

-- Equipo operativo. La tabla puede no existir en instalaciones antiguas;
-- en ese caso el panel usa el respaldo local y la migración no se detiene.
do $$
begin
  if to_regclass('public.equipo_operativo') is not null then
    execute 'drop policy if exists ecopillco_manage_equipo_operativo on public.equipo_operativo';
    execute $policy$
      create policy ecopillco_manage_equipo_operativo on public.equipo_operativo
        for all to authenticated
        using (public.ecopillco_has_permission('equipo'))
        with check (public.ecopillco_has_permission('equipo'))
    $policy$;
  end if;
end $$;

-- Campañas.
drop policy if exists ecopillco_manage_campaigns on public.campanas_popup;
create policy ecopillco_manage_campaigns on public.campanas_popup
  for all to authenticated
  using (public.ecopillco_has_permission('campanas'))
  with check (public.ecopillco_has_permission('campanas'));

-- Avisos masivos.
drop policy if exists ecopillco_manage_notifications on public.notificaciones;
create policy ecopillco_manage_notifications on public.notificaciones
  for all to authenticated
  using (public.ecopillco_has_permission('avisos'))
  with check (public.ecopillco_has_permission('avisos'));

-- Centro de ayuda.
drop policy if exists ecopillco_support_select on public.solicitudes_ayuda;
create policy ecopillco_support_select on public.solicitudes_ayuda
  for select to authenticated
  using (public.ecopillco_has_permission('reportes') or usuario_id = auth.uid());

drop policy if exists ecopillco_support_update on public.solicitudes_ayuda;
create policy ecopillco_support_update on public.solicitudes_ayuda
  for update to authenticated
  using (public.ecopillco_has_permission('reportes'))
  with check (public.ecopillco_has_permission('reportes'));

-- Registros de campo: lectura y cierre de incidencias.
drop policy if exists ecopillco_read_field_records on public.registros_campo;
create policy ecopillco_read_field_records on public.registros_campo
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_field_select_guard on public.registros_campo;
create policy ecopillco_field_select_guard on public.registros_campo as restrictive
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_resolve_field_records on public.registros_campo;
create policy ecopillco_resolve_field_records on public.registros_campo
  for update to authenticated
  using (public.ecopillco_has_permission('reportes'))
  with check (public.ecopillco_has_permission('reportes'));

-- Tipificación y pesajes: lectura para supervisión.
drop policy if exists ecopillco_read_waste_typing on public.registros_residuos;
create policy ecopillco_read_waste_typing on public.registros_residuos
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_waste_select_guard on public.registros_residuos;
create policy ecopillco_waste_select_guard on public.registros_residuos as restrictive
  for select to authenticated
  using (
    conductor_id = auth.uid()
    or public.ecopillco_has_permission('reportes')
    or (
      tipo_registro = 'segregacion'
      and codigo_segregacion <> ''
      and codigo_segregacion = public.ecopillco_my_segregation_code()
    )
  );

drop policy if exists ecopillco_read_weighings on public.registros_pesaje;
create policy ecopillco_read_weighings on public.registros_pesaje
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_weighing_select_guard on public.registros_pesaje;
create policy ecopillco_weighing_select_guard on public.registros_pesaje as restrictive
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

-- Geocercas.
drop policy if exists ecopillco_manage_geocercas on public.geocercas_rutas;
create policy ecopillco_manage_geocercas on public.geocercas_rutas
  for all to authenticated
  using (public.ecopillco_has_permission('monitoreo'))
  with check (public.ecopillco_has_permission('monitoreo'));

-- Códigos de segregación.
drop policy if exists ecopillco_manage_segregation_codes on public.codigos_segregacion;
create policy ecopillco_manage_segregation_codes on public.codigos_segregacion
  for all to authenticated
  using (public.ecopillco_has_permission('segregacion'))
  with check (public.ecopillco_has_permission('segregacion'));

grant usage on schema public to anon, authenticated;

comment on column public.usuarios.permisos is
  'Permisos del panel. Si está vacío se usan los del rol; el administrador puede ajustarlos por usuario.';
comment on table public.puntos_recoleccion is
  'Puntos de reciclaje, acopio o contenedores registrados por el municipio y dibujados en el mapa.';

notify pgrst, 'reload schema';
commit;

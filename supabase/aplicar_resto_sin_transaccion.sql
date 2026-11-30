-- EcoPillco — Resto de la migración 003, sin transacción.
-- Ejecutar completo. Si una sentencia falla, las anteriores quedan guardadas.

/* ------------------------- Equipo operativo ------------------------------ */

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

/* --------------------------- Despacho ------------------------------------ */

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

/* ---------------------- Puntos de recolección ---------------------------- */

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

/* ---------------------- Geocercas y alertas ------------------------------ */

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

/* ---------------------- Programación ------------------------------------- */

drop policy if exists ecopillco_manage_route_assignments on public.asignaciones_rutas;
create policy ecopillco_manage_route_assignments on public.asignaciones_rutas
  for all to authenticated
  using (public.ecopillco_has_permission('programacion'))
  with check (public.ecopillco_has_permission('programacion'));

/* ------------------- Columnas opcionales de push ------------------------- */

do $$
begin
  if to_regclass('public.alertas_geocerca') is not null then
    execute 'alter table public.alertas_geocerca add column if not exists notificado_en timestamptz';
  end if;
  if to_regclass('public.notificaciones') is not null then
    execute 'alter table public.notificaciones add column if not exists push_enviado_en timestamptz';
  end if;
end $$;

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';

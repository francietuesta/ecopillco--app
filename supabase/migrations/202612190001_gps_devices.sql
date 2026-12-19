-- Módulo 1 — Rastreadores GPS del vehículo (IMEI → ruta).
-- Apply after 202612160001_delete_dashboard_items.sql in the Supabase SQL Editor.
-- Este archivo es idempotente: se puede re-ejecutar sin efectos secundarios.
--
-- El IMEI identifica al rastreador del camión. El receptor (Traccar o el
-- gateway propio) lo busca en esta tabla para escribir la posición en
-- `posiciones_flota` con `fuente = 'rastreador'`. La app móvil no lee esta
-- tabla: solo recibe las posiciones ya asociadas a una ruta.

begin;

/* --------------------------- Tabla de dispositivos ------------------------ */

create table if not exists public.dispositivos_gps (
  id uuid primary key default gen_random_uuid(),
  -- IMEI del rastreador (solo dígitos). Se normaliza en el trigger.
  imei text not null,
  -- Ruta a la que reporta el equipo (por ejemplo 'ruta-1'). Puede quedar nula
  -- hasta que se defina a qué ruta/camión se asigna.
  ruta_id text,
  -- Placa o código del vehículo (por ejemplo 'EP-01').
  vehiculo text not null default '',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dispositivos_gps_imei_formato
    check (imei ~ '^[0-9]{10,20}$'),
  constraint dispositivos_gps_imei_unico unique (imei),
  constraint dispositivos_gps_ruta_no_vacia
    check (ruta_id is null or btrim(ruta_id) <> '')
);

-- Un solo rastreador activo por ruta: evita que dos equipos sobrescriban la
-- misma fila de `posiciones_flota` (que es una por `ruta_id`).
create unique index if not exists dispositivos_gps_ruta_activa_unica
  on public.dispositivos_gps (ruta_id)
  where activo and ruta_id is not null;

create index if not exists dispositivos_gps_activo_idx
  on public.dispositivos_gps (activo);

-- Normaliza el IMEI (quita espacios o guiones) y actualiza `updated_at`.
create or replace function public.ecopillco_normalizar_dispositivo_gps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.imei := regexp_replace(coalesce(new.imei, ''), '[^0-9]', '', 'g');
  new.ruta_id := nullif(btrim(coalesce(new.ruta_id, '')), '');
  new.vehiculo := btrim(coalesce(new.vehiculo, ''));
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_normalizar_dispositivo_gps() from public, anon, authenticated;

drop trigger if exists ecopillco_normalizar_dispositivo_gps on public.dispositivos_gps;
create trigger ecopillco_normalizar_dispositivo_gps
  before insert or update on public.dispositivos_gps
  for each row execute function public.ecopillco_normalizar_dispositivo_gps();

/* ------------------------------- Seguridad -------------------------------- */

alter table public.dispositivos_gps enable row level security;
revoke all on public.dispositivos_gps from anon, authenticated;
grant select, insert, update, delete on public.dispositivos_gps to authenticated;

-- Solo el administrador ve y edita los IMEI. El receptor usa la llave de
-- servicio (service_role), que omite RLS.
drop policy if exists ecopillco_read_gps_devices on public.dispositivos_gps;
create policy ecopillco_read_gps_devices on public.dispositivos_gps
  for select to authenticated
  using (public.ecopillco_is_admin());

drop policy if exists ecopillco_manage_gps_devices on public.dispositivos_gps;
create policy ecopillco_manage_gps_devices on public.dispositivos_gps
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

/* --------------- La simulación no pisa al rastreador real ----------------- */

-- Igual que con el GPS del celular, la simulación del panel no debe
-- sobrescribir la última posición de un rastreador mientras esté vigente.
create or replace function public.ecopillco_protect_real_fleet_position()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.fuente in ('celular', 'rastreador')
     and new.fuente = 'simulacion'
     and old.actualizado_en > now() - interval '3 minutes' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.ecopillco_protect_real_fleet_position() from public, anon, authenticated;

drop trigger if exists ecopillco_protect_real_fleet_position on public.posiciones_flota;
create trigger ecopillco_protect_real_fleet_position
  before update on public.posiciones_flota
  for each row execute function public.ecopillco_protect_real_fleet_position();

comment on table public.dispositivos_gps is
  'Rastreadores GPS por IMEI asociados a una ruta y vehículo. El receptor los usa para publicar posiciones con fuente = rastreador.';
comment on column public.dispositivos_gps.imei is
  'IMEI del rastreador (solo dígitos, 10 a 20).';
comment on column public.dispositivos_gps.ruta_id is
  'Ruta donde reporta el equipo (por ejemplo ruta-1). Null hasta asignarla.';
comment on function public.ecopillco_protect_real_fleet_position() is
  'Mantiene la última posición real (celular o rastreador) cuando la simulación del panel intenta sobrescribirla.';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

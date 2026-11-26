-- Notificaciones push · «El camión está a 5 minutos de tu casa».
-- Apply after 202611260005_support_request_coordinates.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- 1. `push_tokens` guarda el token Expo Push de cada dispositivo. El cliente lo
--    registra con el RPC `ecopillco_register_push_token` (reasigna el token si el
--    mismo celular cambia de cuenta).
-- 2. `ubicaciones_hogar` guarda el domicilio del vecino en el servidor, porque
--    la notificación debe enviarse aunque la app esté cerrada.
-- 3. `posiciones_flota` recibe la última posición de cada camión (la publican el
--    celular del conductor y la simulación del panel administrativo).
-- 4. `alertas_camion` registra cada aviso enviado para no repetirlo en la misma
--    media hora.

begin;

/* ------------------------------- Push tokens ------------------------------ */

create table if not exists public.push_tokens (
  token text primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  plataforma text not null default 'android'
    check (plataforma in ('android', 'ios')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_usuario_idx
  on public.push_tokens (usuario_id)
  where activo;

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon;
grant select, delete on public.push_tokens to authenticated;

drop policy if exists ecopillco_read_push_tokens on public.push_tokens;
create policy ecopillco_read_push_tokens on public.push_tokens for select to authenticated
  using (usuario_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_delete_push_tokens on public.push_tokens;
create policy ecopillco_delete_push_tokens on public.push_tokens for delete to authenticated
  using (usuario_id = auth.uid() or public.ecopillco_is_admin());

comment on table public.push_tokens is
  'Tokens Expo Push de los dispositivos. El servidor los usa para avisar que el camión está a 5 minutos.';

/**
 * Registra (o reasigna) el token del dispositivo al usuario autenticado. Se usa
 * un RPC security definer porque el mismo celular puede iniciar sesión con otra
 * cuenta y un INSERT directo no podría reclamar un token ajeno.
 */
create or replace function public.ecopillco_register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_platform text := case when p_platform in ('android', 'ios') then p_platform else 'android' end;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para activar las notificaciones.';
  end if;
  if p_token is null or char_length(btrim(p_token)) < 10 then
    raise exception 'Token de notificación inválido.';
  end if;

  insert into public.push_tokens (token, usuario_id, plataforma, activo, updated_at)
  values (btrim(p_token), auth.uid(), v_platform, true, now())
  on conflict (token) do update
    set usuario_id = excluded.usuario_id,
        plataforma = excluded.plataforma,
        activo = true,
        updated_at = now();
end;
$$;

revoke all on function public.ecopillco_register_push_token(text, text) from public, anon;
grant execute on function public.ecopillco_register_push_token(text, text) to authenticated;

/* ---------------------------- Domicilio del vecino ------------------------ */

create table if not exists public.ubicaciones_hogar (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  etiqueta text not null default 'Mi punto de recolección',
  latitud double precision not null,
  longitud double precision not null,
  ruta_id text not null default '',
  updated_at timestamptz not null default now(),
  constraint ubicaciones_hogar_lat_check check (latitud between -90 and 90),
  constraint ubicaciones_hogar_lng_check check (longitud between -180 and 180),
  constraint ubicaciones_hogar_etiqueta_len
    check (char_length(btrim(etiqueta)) between 1 and 120)
);

alter table public.ubicaciones_hogar enable row level security;
revoke all on public.ubicaciones_hogar from anon;
grant select, insert, update, delete on public.ubicaciones_hogar to authenticated;

drop policy if exists ecopillco_read_home_locations on public.ubicaciones_hogar;
create policy ecopillco_read_home_locations on public.ubicaciones_hogar for select to authenticated
  using (usuario_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_write_home_locations on public.ubicaciones_hogar;
create policy ecopillco_write_home_locations on public.ubicaciones_hogar for insert to authenticated
  with check (usuario_id = auth.uid());

drop policy if exists ecopillco_update_home_locations on public.ubicaciones_hogar;
create policy ecopillco_update_home_locations on public.ubicaciones_hogar for update to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

drop policy if exists ecopillco_delete_home_locations on public.ubicaciones_hogar;
create policy ecopillco_delete_home_locations on public.ubicaciones_hogar for delete to authenticated
  using (usuario_id = auth.uid() or public.ecopillco_is_admin());

comment on table public.ubicaciones_hogar is
  'Domicilio georreferenciado del vecino para calcular la ETA del camión y enviar la push.';

/* --------------------------- Posición de los camiones --------------------- */

create table if not exists public.posiciones_flota (
  ruta_id text primary key,
  conductor_id uuid references auth.users (id) on delete set null,
  conductor_nombre text not null default '',
  vehiculo text not null default '',
  latitud double precision not null,
  longitud double precision not null,
  estado text not null default 'en_curso'
    check (estado in ('pendiente', 'en_curso', 'completada')),
  actualizado_en timestamptz not null default now(),
  constraint posiciones_flota_lat_check check (latitud between -90 and 90),
  constraint posiciones_flota_lng_check check (longitud between -180 and 180)
);

create index if not exists posiciones_flota_actualizado_idx
  on public.posiciones_flota (actualizado_en desc);

alter table public.posiciones_flota enable row level security;
revoke all on public.posiciones_flota from anon;
grant select, insert, update on public.posiciones_flota to authenticated;

drop policy if exists ecopillco_read_fleet_positions on public.posiciones_flota;
create policy ecopillco_read_fleet_positions on public.posiciones_flota for select to authenticated
  using (public.ecopillco_is_admin() or public.ecopillco_is_field_operator());

drop policy if exists ecopillco_create_fleet_position on public.posiciones_flota;
create policy ecopillco_create_fleet_position on public.posiciones_flota for insert to authenticated
  with check (conductor_id = auth.uid() and public.ecopillco_is_field_operator());

drop policy if exists ecopillco_update_fleet_position on public.posiciones_flota;
create policy ecopillco_update_fleet_position on public.posiciones_flota for update to authenticated
  using (public.ecopillco_is_field_operator())
  with check (public.ecopillco_is_field_operator() and conductor_id = auth.uid());

comment on table public.posiciones_flota is
  'Última posición conocida de cada camión. La escribe el conductor (o la simulación del panel) y la lee la Edge Function de avisos.';

/* ------------------------- Alertas ya enviadas (dedupe) ------------------- */

create table if not exists public.alertas_camion (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  ruta_id text not null default '',
  distancia_m numeric(10, 2),
  eta_segundos integer,
  enviada_en timestamptz not null default now()
);

create index if not exists alertas_camion_usuario_idx
  on public.alertas_camion (usuario_id, enviada_en desc);

alter table public.alertas_camion enable row level security;
revoke all on public.alertas_camion from anon, authenticated;
grant select on public.alertas_camion to authenticated;

drop policy if exists ecopillco_read_truck_alerts on public.alertas_camion;
create policy ecopillco_read_truck_alerts on public.alertas_camion for select to authenticated
  using (usuario_id = auth.uid() or public.ecopillco_is_admin());

comment on table public.alertas_camion is
  'Historial de avisos «camión a 5 minutos» enviados. Solo lo escribe la Edge Function con service role.';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- Módulo 1 — Tiempo real, geocercas en backend y alertas automáticas.
-- Apply after 202611290001_citizen_signup_profile_data.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- Esta migración NO depende de una API externa de GPS. Trabaja con la tabla
-- `posiciones_flota`, que hoy recibe la simulación y mañana recibirá la posición
-- real del celular o del rastreador del vehículo.
--
-- 1. `geocercas_rutas` guarda el polígono (o el corredor de la ruta) en backend.
-- 2. Un trigger evalúa cada posición y marca `fuera_geocerca`.
-- 3. `alertas_geocerca` registra el desvío una sola vez y se resuelve al volver.
-- 4. Las tablas se publican en Supabase Realtime para que el panel se actualice
--    sin recargar la pantalla.

begin;

/* ------------------------------ Geocercas -------------------------------- */

create table if not exists public.geocercas_rutas (
  id uuid primary key default gen_random_uuid(),
  ruta_id text not null unique,
  nombre text not null default '',
  -- Polígono GeoJSON: {"type":"Polygon","coordinates":[[[lng,lat],...]]}
  poligono jsonb,
  -- Corredor GeoJSON: {"type":"LineString","coordinates":[[lng,lat],...]}
  linea jsonb,
  buffer_m numeric(8, 2) not null default 120,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint geocercas_rutas_poligono_valido check (
    poligono is null
    or (
      jsonb_typeof(poligono) = 'object'
      and poligono ->> 'type' = 'Polygon'
      and jsonb_typeof(poligono -> 'coordinates') = 'array'
      and case
        when jsonb_typeof(poligono -> 'coordinates') = 'array'
          then jsonb_array_length(poligono -> 'coordinates')
        else 0
      end >= 1
    )
  ),
  constraint geocercas_rutas_linea_valida check (
    linea is null
    or (
      jsonb_typeof(linea) = 'object'
      and linea ->> 'type' = 'LineString'
      and jsonb_typeof(linea -> 'coordinates') = 'array'
      and case
        when jsonb_typeof(linea -> 'coordinates') = 'array'
          then jsonb_array_length(linea -> 'coordinates')
        else 0
      end >= 2
    )
  ),
  constraint geocercas_rutas_buffer_valido check (buffer_m between 20 and 1000)
);

create index if not exists geocercas_rutas_activa_idx
  on public.geocercas_rutas (activa);

create or replace function public.ecopillco_touch_geocerca()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_geocerca() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_geocerca on public.geocercas_rutas;
create trigger ecopillco_touch_geocerca
  before update on public.geocercas_rutas
  for each row execute function public.ecopillco_touch_geocerca();

alter table public.geocercas_rutas enable row level security;
revoke all on public.geocercas_rutas from anon, authenticated;
grant select on public.geocercas_rutas to anon, authenticated;
grant insert, update, delete on public.geocercas_rutas to authenticated;

drop policy if exists ecopillco_read_geocercas on public.geocercas_rutas;
create policy ecopillco_read_geocercas on public.geocercas_rutas
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_geocercas on public.geocercas_rutas;
create policy ecopillco_manage_geocercas on public.geocercas_rutas
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

/* ------------------- Evaluación espacial sin PostGIS ---------------------- */

/**
 * Devuelve si el punto está dentro de la geocerca y la distancia a la ruta.
 *
 * Si hay polígono, usa point-in-polygon (ray casting). Si no, evalúa el
 * corredor de la ruta: la posición es válida cuando está a `buffer_m` metros
 * o menos de la línea. Ambas geometrías viajan en GeoJSON [lng, lat].
 */
create or replace function public.ecopillco_punto_en_geocerca(
  p_lat double precision,
  p_lng double precision,
  p_poligono jsonb default null,
  p_linea jsonb default null,
  p_buffer_m numeric default 120
)
returns table (dentro boolean, distancia_m numeric)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_coords jsonb;
  v_count integer;
  v_i integer;
  v_j integer;
  v_xi double precision;
  v_yi double precision;
  v_xj double precision;
  v_yj double precision;
  v_inside boolean := false;
  v_best double precision := 1e18;
  v_ax double precision;
  v_ay double precision;
  v_bx double precision;
  v_by double precision;
  v_dx double precision;
  v_dy double precision;
  v_t double precision;
  v_dist double precision;
  v_lat_scale double precision := 110540.0;
  v_lng_scale double precision;
begin
  if p_lat is null or p_lng is null
     or p_lat < -90 or p_lat > 90
     or p_lng < -180 or p_lng > 180 then
    return query select false, null::numeric;
    return;
  end if;

  -- 1) Polígono real, si el administrador lo dibujó.
  if p_poligono is not null
     and jsonb_typeof(p_poligono -> 'coordinates') = 'array' then
    v_coords := p_poligono -> 'coordinates' -> 0;
    if v_coords is not null
       and jsonb_typeof(v_coords) = 'array'
       and jsonb_array_length(v_coords) >= 4 then
      v_count := jsonb_array_length(v_coords);
      for v_i in 0 .. v_count - 1 loop
        v_j := (v_i + v_count - 1) % v_count;
        v_xi := (v_coords -> v_i ->> 0)::double precision;
        v_yi := (v_coords -> v_i ->> 1)::double precision;
        v_xj := (v_coords -> v_j ->> 0)::double precision;
        v_yj := (v_coords -> v_j ->> 1)::double precision;

        if (v_yi > p_lat) <> (v_yj > p_lat) then
          if p_lng < (v_xj - v_xi) * (p_lat - v_yi) / nullif(v_yj - v_yi, 0) + v_xi then
            v_inside := not v_inside;
          end if;
        end if;
      end loop;
      return query select v_inside, 0::numeric;
      return;
    end if;
  end if;

  -- 2) Corredor de la ruta: distancia mínima a la polilínea.
  if p_linea is not null
     and jsonb_typeof(p_linea -> 'coordinates') = 'array' then
    v_coords := p_linea -> 'coordinates';
    if jsonb_typeof(v_coords) = 'array'
       and jsonb_array_length(v_coords) >= 2 then
      v_count := jsonb_array_length(v_coords);
      v_lng_scale := 111320.0 * cos(radians(p_lat));

      for v_i in 0 .. v_count - 2 loop
        v_ax := ((v_coords -> v_i ->> 0)::double precision - p_lng) * v_lng_scale;
        v_ay := ((v_coords -> v_i ->> 1)::double precision - p_lat) * v_lat_scale;
        v_bx := ((v_coords -> (v_i + 1) ->> 0)::double precision - p_lng) * v_lng_scale;
        v_by := ((v_coords -> (v_i + 1) ->> 1)::double precision - p_lat) * v_lat_scale;
        v_dx := v_bx - v_ax;
        v_dy := v_by - v_ay;

        if (v_dx * v_dx + v_dy * v_dy) = 0 then
          v_t := 0;
        else
          v_t := greatest(0, least(1, -(v_ax * v_dx + v_ay * v_dy) / (v_dx * v_dx + v_dy * v_dy)));
        end if;

        v_dist := sqrt((v_ax + v_dx * v_t) ^ 2 + (v_ay + v_dy * v_t) ^ 2);
        if v_dist < v_best then
          v_best := v_dist;
        end if;
      end loop;

      return query select (v_best <= p_buffer_m::double precision), round(v_best::numeric, 2);
      return;
    end if;
  end if;

  -- 3) Sin geometría configurada: no se generan falsos desvíos.
  return query select true, null::numeric;
end;
$$;
revoke all on function public.ecopillco_punto_en_geocerca(
  double precision, double precision, jsonb, jsonb, numeric
) from public, anon, authenticated;

/* --------------------- Campos de estado en la flota ----------------------- */

alter table public.posiciones_flota
  add column if not exists fuente text not null default 'simulacion',
  add column if not exists fuera_geocerca boolean not null default false,
  add column if not exists distancia_ruta_m numeric(10, 2),
  add column if not exists desviacion_desde timestamptz,
  add column if not exists geocerca_id uuid references public.geocercas_rutas (id) on delete set null;

alter table public.posiciones_flota drop constraint if exists posiciones_flota_fuente_valida;
alter table public.posiciones_flota add constraint posiciones_flota_fuente_valida
  check (fuente in ('simulacion', 'celular', 'rastreador'));

create index if not exists posiciones_flota_fuera_idx
  on public.posiciones_flota (fuera_geocerca)
  where fuera_geocerca;

-- El vecino también necesita ver el camión en el mapa en vivo. Son datos
-- públicos del servicio, no información personal.
drop policy if exists ecopillco_read_public_fleet_positions on public.posiciones_flota;
create policy ecopillco_read_public_fleet_positions on public.posiciones_flota
  for select to authenticated
  using (true);

/* --------------------------- Alertas de desvío ---------------------------- */

create table if not exists public.alertas_geocerca (
  id uuid primary key default gen_random_uuid(),
  ruta_id text not null,
  vehiculo text not null default '',
  conductor_id uuid references auth.users (id) on delete set null,
  conductor_nombre text not null default '',
  latitud double precision not null,
  longitud double precision not null,
  distancia_ruta_m numeric(10, 2),
  estado text not null default 'abierta'
    check (estado in ('abierta', 'resuelta')),
  detectada_en timestamptz not null default now(),
  ultima_posicion_en timestamptz,
  resuelta_en timestamptz,
  constraint alertas_geocerca_lat_check check (latitud between -90 and 90),
  constraint alertas_geocerca_lng_check check (longitud between -180 and 180)
);

create index if not exists alertas_geocerca_estado_idx
  on public.alertas_geocerca (estado, detectada_en desc);

create index if not exists alertas_geocerca_ruta_idx
  on public.alertas_geocerca (ruta_id, detectada_en desc);

-- Solo puede existir una alerta abierta por ruta. Al volver a la geocerca se
-- marca como resuelta y, si vuelve a salir, se crea una nueva.
create unique index if not exists alertas_geocerca_abierta_unica
  on public.alertas_geocerca (ruta_id)
  where estado = 'abierta';

alter table public.alertas_geocerca enable row level security;
revoke all on public.alertas_geocerca from anon, authenticated;
grant select, update on public.alertas_geocerca to authenticated;

drop policy if exists ecopillco_read_geofence_alerts on public.alertas_geocerca;
create policy ecopillco_read_geofence_alerts on public.alertas_geocerca
  for select to authenticated
  using (true);

drop policy if exists ecopillco_resolve_geofence_alerts on public.alertas_geocerca;
create policy ecopillco_resolve_geofence_alerts on public.alertas_geocerca
  for update to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

/* ---------------------- Evaluación automática del desvío ------------------ */

create or replace function public.ecopillco_evaluar_geocerca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_geo record;
  v_dentro boolean;
  v_distancia numeric;
begin
  select *
    into v_geo
    from public.geocercas_rutas
   where ruta_id = new.ruta_id
     and activa
   limit 1;

  if not found then
    new.fuera_geocerca := false;
    new.distancia_ruta_m := null;
    new.desviacion_desde := null;
    new.geocerca_id := null;
    return new;
  end if;

  select g.dentro, g.distancia_m
    into v_dentro, v_distancia
    from public.ecopillco_punto_en_geocerca(
      new.latitud,
      new.longitud,
      v_geo.poligono,
      v_geo.linea,
      v_geo.buffer_m
    ) as g;

  new.geocerca_id := v_geo.id;
  new.distancia_ruta_m := v_distancia;

  if v_dentro then
    new.fuera_geocerca := false;
    new.desviacion_desde := null;

    update public.alertas_geocerca
       set estado = 'resuelta',
           resuelta_en = now(),
           ultima_posicion_en = now(),
           latitud = new.latitud,
           longitud = new.longitud,
           distancia_ruta_m = v_distancia
     where ruta_id = new.ruta_id
       and estado = 'abierta';
  else
    if new.fuera_geocerca is not true then
      new.fuera_geocerca := true;
      new.desviacion_desde := now();

      insert into public.alertas_geocerca (
        ruta_id, vehiculo, conductor_id, conductor_nombre,
        latitud, longitud, distancia_ruta_m, estado,
        detectada_en, ultima_posicion_en
      ) values (
        new.ruta_id, new.vehiculo, new.conductor_id, new.conductor_nombre,
        new.latitud, new.longitud, v_distancia, 'abierta',
        now(), now()
      )
      on conflict do nothing;
    else
      update public.alertas_geocerca
         set latitud = new.latitud,
             longitud = new.longitud,
             distancia_ruta_m = v_distancia,
             ultima_posicion_en = now()
       where ruta_id = new.ruta_id
         and estado = 'abierta';
    end if;
  end if;

  return new;
end;
$$;
revoke all on function public.ecopillco_evaluar_geocerca() from public, anon, authenticated;

drop trigger if exists ecopillco_evaluar_geocerca on public.posiciones_flota;
create trigger ecopillco_evaluar_geocerca
  before insert or update of latitud, longitud, ruta_id on public.posiciones_flota
  for each row execute function public.ecopillco_evaluar_geocerca();

/* ------------------------- Geocercas iniciales ---------------------------- */

-- Corredores aproximados de las seis rutas. Si el administrador dibuja un
-- recorrido, `route-assignments.ts` actualiza `linea` con el trazo real.
insert into public.geocercas_rutas (ruta_id, nombre, linea, buffer_m, activa)
values
  ('ruta-1', 'RUTA I',
   '{"type":"LineString","coordinates":[[-76.2489,-9.9561],[-76.2480,-9.9581],[-76.2471,-9.9603],[-76.2462,-9.9624],[-76.2453,-9.9644],[-76.2446,-9.9661]]}'::jsonb,
   120, true),
  ('ruta-2', 'RUTA II',
   '{"type":"LineString","coordinates":[[-76.2502,-9.9618],[-76.2484,-9.9613],[-76.2466,-9.9608],[-76.2448,-9.9602],[-76.2430,-9.9596],[-76.2412,-9.9590]]}'::jsonb,
   120, true),
  ('ruta-3', 'RUTA III',
   '{"type":"LineString","coordinates":[[-76.2430,-9.9582],[-76.2422,-9.9600],[-76.2414,-9.9618],[-76.2406,-9.9637],[-76.2398,-9.9656]]}'::jsonb,
   120, true),
  ('ruta-4', 'RUTA IV',
   '{"type":"LineString","coordinates":[[-76.2480,-9.9561],[-76.2471,-9.9581],[-76.2462,-9.9603],[-76.2453,-9.9624],[-76.2444,-9.9644],[-76.2437,-9.9661]]}'::jsonb,
   120, true),
  ('ruta-5', 'RUTA V',
   '{"type":"LineString","coordinates":[[-76.2502,-9.9626],[-76.2484,-9.9621],[-76.2466,-9.9616],[-76.2448,-9.9610],[-76.2430,-9.9604],[-76.2412,-9.9598]]}'::jsonb,
   120, true),
  ('ruta-6', 'RUTA VI',
   '{"type":"LineString","coordinates":[[-76.2430,-9.9574],[-76.2422,-9.9592],[-76.2414,-9.9610],[-76.2406,-9.9629],[-76.2398,-9.9648]]}'::jsonb,
   120, true)
on conflict (ruta_id) do nothing;

-- Si ya existe un trazo dibujado en la programación y la ruta no tenía
-- geocerca, se usa ese LineString como corredor inicial.
insert into public.geocercas_rutas (ruta_id, nombre, linea, buffer_m, activa)
select distinct on (ruta_id)
  ruta_id,
  coalesce(nullif(btrim(ruta_nombre), ''), ruta_id),
  recorrido,
  120,
  true
from public.asignaciones_rutas
where recorrido is not null
  and jsonb_typeof(recorrido) = 'object'
  and recorrido ->> 'type' = 'LineString'
order by ruta_id, updated_at desc
on conflict (ruta_id) do nothing;

/* --------------------------- Supabase Realtime ---------------------------- */

alter table public.posiciones_flota replica identity full;
alter table public.alertas_geocerca replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'posiciones_flota'
    ) then
      begin
        alter publication supabase_realtime add table public.posiciones_flota;
      exception when others then
        raise notice 'No se pudo publicar posiciones_flota en Realtime: %', sqlerrm;
      end;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'alertas_geocerca'
    ) then
      begin
        alter publication supabase_realtime add table public.alertas_geocerca;
      exception when others then
        raise notice 'No se pudo publicar alertas_geocerca en Realtime: %', sqlerrm;
      end;
    end if;
  end if;
end $$;

comment on table public.geocercas_rutas is
  'Geocerca de cada ruta. Puede ser un polígono GeoJSON o un corredor (LineString + buffer) evaluado en backend.';
comment on table public.alertas_geocerca is
  'Desvíos detectados automáticamente al comparar la posición del camión con la geocerca de su ruta.';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

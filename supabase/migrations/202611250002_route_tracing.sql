-- Módulo 3 · Trazo interactivo de rutas.
-- Apply after 202611240006_route_helpers.sql. Este archivo es idempotente.
--
-- El panel administrativo dibuja la polilínea del recorrido sobre el mapa.
-- `recorrido` guarda un GeoJSON LineString ([lng, lat] por punto), `resumen_ruta`
-- las calles principales detectadas y `distancia_m` la longitud estimada.
-- La vista pública los expone para que conductores y vecinos vean el mismo trazo.

begin;

alter table public.asignaciones_rutas
  add column if not exists recorrido jsonb,
  add column if not exists resumen_ruta text not null default '',
  add column if not exists distancia_m numeric;

-- Un trazo guardado debe ser un LineString con al menos dos posiciones.
alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_recorrido_valido;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_recorrido_valido
  check (
    recorrido is null
    or (
      jsonb_typeof(recorrido) = 'object'
      and recorrido ->> 'type' = 'LineString'
      and jsonb_typeof(recorrido -> 'coordinates') = 'array'
      and jsonb_array_length(recorrido -> 'coordinates') >= 2
    )
  );

create or replace view public.cronograma_distrital
with (security_invoker = true) as
select
  id, ruta_id, ruta_nombre, zona, sector, servicio, dias, turno,
  hora_inicio, hora_fin, cuadrilla,
  case when btrim(conductor_nombre) = '' then null else conductor_nombre end as conductor_nombre,
  notas, activa, updated_at, ayudantes,
  recorrido, resumen_ruta, distancia_m
from public.asignaciones_rutas
where activa;

revoke all on public.cronograma_distrital from anon, authenticated;
grant select on public.cronograma_distrital to anon, authenticated;

notify pgrst, 'reload schema';
commit;

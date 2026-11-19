-- Módulo 3 · Gestión de Rutas y Horarios (Pillcomarca).
-- Apply after 202611170002_module_one_access.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `asignaciones_rutas` stores the weekly programming created by the admin panel
-- (route, zone, service, days, shift, schedule, driver/crew).
-- `cronograma_distrital` is the public read model used by citizens and drivers.
--
-- The app also keeps a local copy, so every screen works before this migration
-- is applied. Public reads (anon) let the citizen cronograma come from Supabase;
-- writes require a real Supabase admin session (`ecopillco_is_admin()`).

begin;

create table if not exists public.asignaciones_rutas (
  id uuid primary key default gen_random_uuid(),
  ruta_id text not null,
  ruta_nombre text not null default '',
  zona text not null default '',
  sector text not null default '',
  servicio text not null default 'general'
    check (servicio in ('general', 'reciclaje')),
  dias text[] not null default array['lun']::text[],
  turno text not null default 'manana'
    check (turno in ('manana', 'tarde', 'noche')),
  hora_inicio time not null default '07:00',
  hora_fin time not null default '09:00',
  cuadrilla text not null default '',
  conductor_id uuid references auth.users(id) on delete set null,
  conductor_nombre text not null default '',
  notas text not null default '',
  activa boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Validate the programming even if it is inserted directly with SQL.
alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_dias_validos;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_dias_validos
  check (dias <@ array['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom']::text[]);

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_dias_cantidad;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_dias_cantidad
  check (cardinality(dias) between 1 and 7);

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_horario_valido;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_horario_valido
  check (hora_fin > hora_inicio);

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_zona_valida;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_zona_valida
  check (char_length(btrim(zona)) between 2 and 80);

create index if not exists asignaciones_rutas_cronograma_idx
  on public.asignaciones_rutas (activa, zona, servicio, turno);

-- Keep updated_at accurate for every edit made from the admin panel.
create or replace function public.ecopillco_touch_asignacion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_asignacion() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_asignacion on public.asignaciones_rutas;
create trigger ecopillco_touch_asignacion
  before update on public.asignaciones_rutas
  for each row execute function public.ecopillco_touch_asignacion();

-- Row level security: the district schedule is public, edits are admin-only.
alter table public.asignaciones_rutas enable row level security;

revoke all on public.asignaciones_rutas from anon, authenticated;
grant select on public.asignaciones_rutas to anon, authenticated;
grant insert, update, delete on public.asignaciones_rutas to authenticated;

drop policy if exists ecopillco_read_route_assignments on public.asignaciones_rutas;
create policy ecopillco_read_route_assignments on public.asignaciones_rutas
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_route_assignments on public.asignaciones_rutas;
create policy ecopillco_manage_route_assignments on public.asignaciones_rutas
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

-- Public read model consumed by the citizen "Cronograma distrital" screen.
create or replace view public.cronograma_distrital
with (security_invoker = true) as
select
  id, ruta_id, ruta_nombre, zona, sector, servicio, dias, turno,
  hora_inicio, hora_fin, cuadrilla,
  case when btrim(conductor_nombre) = '' then null else conductor_nombre end as conductor_nombre,
  notas, activa, updated_at
from public.asignaciones_rutas
where activa;

revoke all on public.cronograma_distrital from anon, authenticated;
grant select on public.cronograma_distrital to anon, authenticated;

-- Programming of demonstration aligned with the app seeds. The admin panel can
-- replace it at any time; `on conflict` keeps re-runs safe.
insert into public.asignaciones_rutas
  (id, ruta_id, ruta_nombre, zona, sector, servicio, dias, turno, hora_inicio, hora_fin, cuadrilla, conductor_nombre, notas, activa)
values
  ('11111111-1111-4111-8111-111111111101', 'ruta-verde', 'Ruta Verde', 'Cayhuayna',
   'Cayhuayna · eje Av. Universitaria', 'general', array['lun', 'mie', 'vie'], 'manana',
   '07:00', '09:00', 'Cuadrilla municipal A', 'Luis Quispe',
   'Recojo domiciliario de residuos generales. Punto de encuentro: losa deportiva de Cayhuayna.', true),
  ('11111111-1111-4111-8111-111111111102', 'ruta-azul', 'Ruta Azul', 'Cayhuayna',
   'Cayhuayna · eje Av. Juan Velasco', 'general', array['mar', 'jue', 'sab'], 'manana',
   '09:00', '11:00', 'Cuadrilla municipal B', 'María Salazar',
   'Cobertura de Av. Juan Velasco Alvarado y calles aledañas. Campana previa al paso del camión.', true),
  ('11111111-1111-4111-8111-111111111103', 'ruta-violeta', 'Ruta Violeta', 'Pillcomarca centro',
   'Pillcomarca · eje Av. Túpac Amaru', 'general', array['lun', 'jue', 'sab'], 'tarde',
   '14:00', '16:00', 'Cuadrilla municipal C', 'Jorge Ramos',
   'Recojo en el casco urbano. Evitar estacionar frente al mercado durante el horario de paso.', true),
  ('11111111-1111-4111-8111-111111111201', 'ruta-verde', 'Ruta Verde', 'Aparicio Pomares',
   'Aparicio Pomares · Jr. Los Álamos', 'reciclaje', array['mar', 'vie'], 'tarde',
   '16:00', '18:00', 'Cuadrilla de reciclaje A', 'Rosa Huamán',
   'Solo residuos aprovechables limpios y secos: plástico, papel, cartón, vidrio y metales.', true),
  ('11111111-1111-4111-8111-111111111202', 'ruta-azul', 'Ruta Azul', 'Huayopampa',
   'Huayopampa · camino principal', 'reciclaje', array['mie'], 'manana',
   '08:00', '10:00', 'Cuadrilla de reciclaje B', 'Édgar Campos',
   'Punto de acopio temporal en la escuela del sector. Entrega tus bolsas verdes al paso de la unidad.', true),
  ('11111111-1111-4111-8111-111111111203', 'ruta-violeta', 'Ruta Violeta', 'San Luis',
   'San Luis · calles del sector', 'reciclaje', array['sab'], 'manana',
   '07:00', '09:00', 'Cuadrilla de reciclaje A', 'Rosa Huamán',
   'Ruta quincenal de aprovechables. Se suspendió el domingo por feriado distrital.', true),
  ('11111111-1111-4111-8111-111111111301', 'ruta-verde', 'Ruta Verde', 'Vista Alegre',
   'Vista Alegre · calles del sector', 'general', array['dom'], 'manana',
   '06:00', '08:00', 'Cuadrilla municipal D', 'Raúl Espinoza',
   'Turno dominical de refuerzo para residuos generales. Horario sujeto a cambios por campañas.', true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;

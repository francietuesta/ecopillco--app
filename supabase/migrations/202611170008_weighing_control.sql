-- Control de Pesaje · Vista del Conductor.
-- Apply after 202611170003_field_records.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- One row per weighing captured in the field. `peso_kg` is the canonical
-- weight used by reports; `peso_ingresado` + `unidad` preserve exactly what
-- the driver typed on the scale. `fecha` is the local calendar day of the
-- driver's shift (America/Lima), so "totales de la jornada" stay stable even
-- when the server is in UTC. `usuario_codigo` / `usuario_nombre` are optional
-- and identify a neighbour registered in the program.

begin;

create table if not exists public.registros_pesaje (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references auth.users(id) on delete cascade,
  conductor_nombre text not null default '',
  ruta_id text not null default '',
  ruta_nombre text not null default '',
  sector text not null,
  usuario_codigo text,
  usuario_nombre text,
  peso_kg numeric(10, 2) not null check (peso_kg > 0 and peso_kg <= 100000),
  peso_ingresado numeric(10, 2) not null check (peso_ingresado > 0),
  unidad text not null default 'kg' check (unidad in ('kg', 't', 'lb')),
  fecha date not null default ((now() at time zone 'America/Lima')::date),
  created_at timestamptz not null default now(),
  constraint registros_pesaje_sector_len check (char_length(btrim(sector)) between 1 and 120),
  constraint registros_pesaje_usuario_len check (char_length(coalesce(usuario_nombre, '')) <= 120),
  constraint registros_pesaje_codigo_len check (char_length(coalesce(usuario_codigo, '')) <= 40)
);

-- If the table existed before this module, add the columns used by the screen.
alter table public.registros_pesaje add column if not exists ruta_nombre text not null default '';
alter table public.registros_pesaje add column if not exists usuario_codigo text;
alter table public.registros_pesaje add column if not exists usuario_nombre text;
alter table public.registros_pesaje add column if not exists peso_ingresado numeric(10, 2);
alter table public.registros_pesaje add column if not exists unidad text not null default 'kg';
alter table public.registros_pesaje add column if not exists fecha date not null
  default ((now() at time zone 'America/Lima')::date);
alter table public.registros_pesaje add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'registros_pesaje_unidad_check') then
    alter table public.registros_pesaje
      add constraint registros_pesaje_unidad_check check (unidad in ('kg', 't', 'lb'));
  end if;
end $$;

create index if not exists registros_pesaje_conductor_idx
  on public.registros_pesaje (conductor_id, fecha desc, created_at desc);
create index if not exists registros_pesaje_fecha_idx
  on public.registros_pesaje (fecha desc);
create index if not exists registros_pesaje_sector_idx
  on public.registros_pesaje (sector);

alter table public.registros_pesaje enable row level security;

-- Only drivers and administrators may write weighings. The function is
-- created by 202611170003_field_records.sql and reads the database role,
-- never user-editable JWT metadata.
revoke all on public.registros_pesaje from anon;
revoke insert, update, delete on public.registros_pesaje from authenticated;
grant select, insert on public.registros_pesaje to authenticated;

drop policy if exists ecopillco_read_weighings on public.registros_pesaje;
create policy ecopillco_read_weighings on public.registros_pesaje for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_create_weighing on public.registros_pesaje;
create policy ecopillco_create_weighing on public.registros_pesaje for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and peso_kg > 0
    and peso_kg <= 100000
    and char_length(btrim(sector)) between 1 and 120
  );

-- Restrictive guards also block older broad policies from exposing other
-- drivers' weighings or allowing a forged conductor_id.
drop policy if exists ecopillco_weighing_select_guard on public.registros_pesaje;
create policy ecopillco_weighing_select_guard on public.registros_pesaje as restrictive for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_weighing_insert_guard on public.registros_pesaje;
create policy ecopillco_weighing_insert_guard on public.registros_pesaje as restrictive for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and peso_kg > 0
    and peso_kg <= 100000
    and char_length(btrim(sector)) between 1 and 120
  );

notify pgrst, 'reload schema';
commit;

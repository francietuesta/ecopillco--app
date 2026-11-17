-- Módulo 2 · Registro Operativo en Campo.
-- Apply after 202611170002_module_one_access.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- One row per field weighing carried out by a driver. The app stores stable
-- ASCII ids (never the Spanish labels) so reports do not break if the wording
-- changes. Photos live in the public `evidencias` bucket; when their upload
-- fails the row is still stored with evidencia_url = null.

begin;

create table if not exists public.registros_campo (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references auth.users(id) on delete cascade,
  conductor_nombre text not null default '',
  ruta_id text not null,
  sector text not null,
  tipo_residuo text not null check (tipo_residuo in ('plastico', 'papel', 'carton', 'vidrio', 'metales')),
  kg numeric(10, 2) not null check (kg > 0),
  incidencia text not null default 'normal'
    check (incidencia in ('normal', 'obstruccion_vial', 'rechazo_material', 'problema_operativo')),
  observacion text not null default '',
  evidencia_url text,
  created_at timestamptz not null default now(),
  constraint registros_campo_observacion_len check (char_length(observacion) <= 600),
  constraint registros_campo_sector_len check (char_length(btrim(sector)) between 1 and 120)
);

create index if not exists registros_campo_conductor_idx
  on public.registros_campo (conductor_id, created_at desc);
create index if not exists registros_campo_created_idx
  on public.registros_campo (created_at desc);
create index if not exists registros_campo_tipo_idx
  on public.registros_campo (tipo_residuo);

alter table public.registros_campo enable row level security;

-- Only drivers and administrators may write field records. The check reads the
-- database role, never user-editable JWT metadata.
create or replace function public.ecopillco_is_field_operator()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.usuarios
    where id = auth.uid()
      and rol::text in ('conductor', 'admin', 'administrador', 'administrativo')
  );
$$;
revoke all on function public.ecopillco_is_field_operator() from public, anon;
grant execute on function public.ecopillco_is_field_operator() to authenticated;

revoke all on public.registros_campo from anon;
revoke insert, update, delete on public.registros_campo from authenticated;
grant select, insert on public.registros_campo to authenticated;

drop policy if exists ecopillco_read_field_records on public.registros_campo;
create policy ecopillco_read_field_records on public.registros_campo for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_create_field_record on public.registros_campo;
create policy ecopillco_create_field_record on public.registros_campo for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and kg > 0
    and char_length(btrim(sector)) between 1 and 120
  );

-- Restrictive guards also block older broad policies from exposing other
-- drivers' records or allowing a forged conductor_id.
drop policy if exists ecopillco_field_select_guard on public.registros_campo;
create policy ecopillco_field_select_guard on public.registros_campo as restrictive for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_field_insert_guard on public.registros_campo;
create policy ecopillco_field_insert_guard on public.registros_campo as restrictive for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and kg > 0
    and char_length(btrim(sector)) between 1 and 120
  );

notify pgrst, 'reload schema';
commit;

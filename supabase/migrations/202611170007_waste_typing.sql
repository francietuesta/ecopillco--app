-- Tipificación de Residuos · Conductor / Cuadrilla.
-- Apply after 202611170003_field_records.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- One row per material classified in a stop. All rows produced by the same
-- save share the client-generated `tipificacion_id`, so the app can group them
-- back into a single "parada" without a second table. The app stores stable
-- ASCII ids (never Spanish labels) so reports survive wording changes.
-- `(tipificacion_id, tipo_material)` is unique, which makes the offline retry
-- idempotent: a row already accepted by the server is never duplicated.

begin;

create table if not exists public.registros_residuos (
  id uuid primary key default gen_random_uuid(),
  tipificacion_id uuid not null,
  conductor_id uuid not null references auth.users(id) on delete cascade,
  conductor_nombre text not null default '',
  ruta_id text not null default '',
  sector text not null,
  tipo_material text not null
    check (tipo_material in ('plastico', 'papel', 'carton', 'vidrio', 'metales', 'otros')),
  peso_kg numeric(10, 2) not null check (peso_kg > 0),
  estado_material text not null default 'limpio_seco'
    check (estado_material in ('limpio_seco', 'mezclado', 'contaminado')),
  observacion text not null default '',
  created_at timestamptz not null default now(),
  constraint registros_residuos_sector_len check (char_length(btrim(sector)) between 1 and 120),
  constraint registros_residuos_observacion_len check (char_length(observacion) <= 600),
  constraint registros_residuos_unique_material unique (tipificacion_id, tipo_material)
);

create index if not exists registros_residuos_conductor_idx
  on public.registros_residuos (conductor_id, created_at desc);
create index if not exists registros_residuos_tipificacion_idx
  on public.registros_residuos (tipificacion_id);
create index if not exists registros_residuos_material_idx
  on public.registros_residuos (tipo_material);
create index if not exists registros_residuos_created_idx
  on public.registros_residuos (created_at desc);

alter table public.registros_residuos enable row level security;

-- Only drivers and administrators may write typifications. The check reads the
-- database role, never user-editable JWT metadata. The function is created by
-- 202611170003_field_records.sql.
revoke all on public.registros_residuos from anon;
revoke insert, update, delete on public.registros_residuos from authenticated;
grant select, insert on public.registros_residuos to authenticated;

drop policy if exists ecopillco_read_waste_typing on public.registros_residuos;
create policy ecopillco_read_waste_typing on public.registros_residuos for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_create_waste_typing on public.registros_residuos;
create policy ecopillco_create_waste_typing on public.registros_residuos for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and peso_kg > 0
    and char_length(btrim(sector)) between 1 and 120
  );

-- Restrictive guards also block older broad policies from exposing other
-- drivers' typifications or allowing a forged conductor_id.
drop policy if exists ecopillco_waste_select_guard on public.registros_residuos;
create policy ecopillco_waste_select_guard on public.registros_residuos as restrictive for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_waste_insert_guard on public.registros_residuos;
create policy ecopillco_waste_insert_guard on public.registros_residuos as restrictive for insert to authenticated
  with check (
    conductor_id = auth.uid()
    and public.ecopillco_is_field_operator()
    and peso_kg > 0
    and char_length(btrim(sector)) between 1 and 120
  );

notify pgrst, 'reload schema';
commit;

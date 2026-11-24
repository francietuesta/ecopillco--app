-- Tipificación con segregación en origen y códigos QR.
-- Apply after 202611170007_waste_typing.sql and 202611170004_evidence_bucket.sql.
-- This file is idempotent: it can be re-run safely.
--
-- Adds to `registros_residuos`:
--   tipo_registro        recoleccion | segregacion
--   codigo_segregacion   code read from the citizen QR (ECO-SEG-0000)
--   evidencia_url        optional photo stored in the `evidencias` bucket
--
-- Also creates `codigos_segregacion`, the catalog of issued codes. Drivers can
-- read the active codes; only administrators can create or disable them.

begin;

alter table public.registros_residuos
  add column if not exists tipo_registro text not null default 'recoleccion',
  add column if not exists codigo_segregacion text not null default '',
  add column if not exists evidencia_url text;

alter table public.registros_residuos drop constraint if exists registros_residuos_tipo_registro_valido;
alter table public.registros_residuos add constraint registros_residuos_tipo_registro_valido
  check (tipo_registro in ('recoleccion', 'segregacion'));

alter table public.registros_residuos drop constraint if exists registros_residuos_segregacion_codigo;
alter table public.registros_residuos add constraint registros_residuos_segregacion_codigo
  check (
    tipo_registro <> 'segregacion'
    or codigo_segregacion ~ '^ECO-SEG-[0-9]{4}$'
  );

alter table public.registros_residuos drop constraint if exists registros_residuos_evidencia_len;
alter table public.registros_residuos add constraint registros_residuos_evidencia_len
  check (evidencia_url is null or char_length(evidencia_url) <= 2000);

create index if not exists registros_residuos_segregacion_idx
  on public.registros_residuos (tipo_registro, codigo_segregacion);

create table if not exists public.codigos_segregacion (
  codigo text primary key,
  sector text not null,
  titular text not null default '',
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.codigos_segregacion drop constraint if exists codigos_segregacion_formato;
alter table public.codigos_segregacion add constraint codigos_segregacion_formato
  check (codigo ~ '^ECO-SEG-[0-9]{4}$');

alter table public.codigos_segregacion drop constraint if exists codigos_segregacion_sector_len;
alter table public.codigos_segregacion add constraint codigos_segregacion_sector_len
  check (char_length(btrim(sector)) between 1 and 120);

alter table public.codigos_segregacion drop constraint if exists codigos_segregacion_titular_len;
alter table public.codigos_segregacion add constraint codigos_segregacion_titular_len
  check (char_length(titular) <= 120);

alter table public.codigos_segregacion enable row level security;

revoke all on public.codigos_segregacion from anon, authenticated;
grant select on public.codigos_segregacion to authenticated;
grant insert, update, delete on public.codigos_segregacion to authenticated;

drop policy if exists ecopillco_read_segregation_codes on public.codigos_segregacion;
create policy ecopillco_read_segregation_codes on public.codigos_segregacion
  for select to authenticated
  using (activo or public.ecopillco_is_admin());

drop policy if exists ecopillco_manage_segregation_codes on public.codigos_segregacion;
create policy ecopillco_manage_segregation_codes on public.codigos_segregacion
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

-- Demonstration codes aligned with the app fallback. Administrators can add the
-- real codes issued to neighbours and disable these demo rows when needed.
insert into public.codigos_segregacion (codigo, sector, titular, activo)
values
  ('ECO-SEG-0001', 'Cayhuayna · eje Universitaria', 'Familia Quispe', true),
  ('ECO-SEG-0002', 'Cayhuayna · eje Universitaria', 'Familia Rojas', true),
  ('ECO-SEG-0003', 'Cayhuayna · eje Universitaria', 'Familia Ramos', true),
  ('ECO-SEG-0004', 'Cayhuayna · eje Universitaria', 'Familia Vega', true),
  ('ECO-SEG-0005', 'Cayhuayna · eje Juan Velasco', 'Familia Flores', true),
  ('ECO-SEG-0006', 'Cayhuayna · eje Juan Velasco', 'Familia Chávez', true),
  ('ECO-SEG-0007', 'Cayhuayna · eje Juan Velasco', 'Familia Torres', true),
  ('ECO-SEG-0008', 'Cayhuayna · eje Juan Velasco', 'Familia Mendoza', true),
  ('ECO-SEG-0009', 'Pillcomarca · eje Túpac Amaru', 'Familia Salazar', true),
  ('ECO-SEG-0010', 'Pillcomarca · eje Túpac Amaru', 'Familia Huamán', true),
  ('ECO-SEG-0011', 'Pillcomarca · eje Túpac Amaru', 'Familia Espinoza', true),
  ('ECO-SEG-0012', 'Pillcomarca · eje Túpac Amaru', 'Familia Paredes', true)
on conflict (codigo) do nothing;

notify pgrst, 'reload schema';
commit;

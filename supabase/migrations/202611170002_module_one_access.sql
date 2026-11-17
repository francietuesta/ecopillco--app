-- Run after 202611170001_public_signup_profile.sql on an existing installation.
-- Migration 001 creates usuarios on fresh installations. The ensure-profile
-- function below also repairs public accounts that have no usuarios row yet.
begin;

create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text,
  rol text not null default 'ciudadano'
);
-- Older installations of usuarios were created without email.
alter table public.usuarios add column if not exists email text;

create table if not exists public.reportes (
  id uuid primary key default gen_random_uuid(),
  descripcion text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  estado text not null default 'pendiente',
  usuario_id uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.reportes add column if not exists usuario_id uuid default auth.uid() references auth.users(id) on delete set null;
alter table public.reportes add column if not exists created_at timestamptz not null default now();
-- Older installations used latitud/longitud and did not have estado.
alter table public.reportes add column if not exists lat double precision;
alter table public.reportes add column if not exists lng double precision;
alter table public.reportes add column if not exists estado text not null default 'pendiente';

-- The function checks the database role, never user-editable JWT metadata.
create or replace function public.ecopillco_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.usuarios where id = auth.uid() and rol::text in ('admin', 'administrador', 'administrativo'));
$$;
revoke all on function public.ecopillco_is_admin() from public, anon;
grant execute on function public.ecopillco_is_admin() to authenticated;

-- Own-profile recovery for accounts created before signup profile persistence.
-- Administrative privileges can only be assigned by a trusted database operator.
create or replace function public.ecopillco_ensure_public_profile()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Se requiere una sesión'; end if;
  insert into public.usuarios (id, nombre, email, rol)
  select profile.id, profile.nombre, profile.email, profile.rol
  from auth.users as account
  cross join lateral jsonb_populate_record(null::public.usuarios, jsonb_build_object(
    'id', account.id,
    'nombre', coalesce(nullif(btrim(account.raw_user_meta_data ->> 'nombre'), ''), 'Vecino'),
    'email', account.email,
    'rol', case when account.raw_user_meta_data ->> 'rol' = 'conductor' then 'conductor' else 'ciudadano' end
  )) as profile
  where account.id = auth.uid()
  on conflict (id) do nothing;
end;
$$;
revoke all on function public.ecopillco_ensure_public_profile() from public, anon;
grant execute on function public.ecopillco_ensure_public_profile() to authenticated;

alter table public.usuarios enable row level security;
alter table public.reportes enable row level security;

-- Revoke direct role editing even if older permissive policies exist.
revoke all on public.usuarios from anon, authenticated;
grant select on public.usuarios to authenticated;
-- The app may create its own default profile when a legacy account has no
-- usuarios row yet. Only the owner ID and public roles are accepted below.
grant insert (id, nombre, email, rol) on public.usuarios to authenticated;

drop policy if exists ecopillco_read_profile on public.usuarios;
create policy ecopillco_read_profile on public.usuarios for select to authenticated
  using (id = auth.uid() or public.ecopillco_is_admin());

drop policy if exists ecopillco_create_profile on public.usuarios;
create policy ecopillco_create_profile on public.usuarios for insert to authenticated
  with check (id = auth.uid() and rol::text in ('ciudadano', 'conductor'));

-- Restrictive guards also block older broad policies from exposing other
-- profiles or allowing a user to create a row for a different ID.
drop policy if exists ecopillco_profile_select_guard on public.usuarios;
create policy ecopillco_profile_select_guard on public.usuarios as restrictive for select to authenticated
  using (id = auth.uid() or public.ecopillco_is_admin());
drop policy if exists ecopillco_profile_insert_guard on public.usuarios;
create policy ecopillco_profile_insert_guard on public.usuarios as restrictive for insert to authenticated
  with check (id = auth.uid() and rol::text in ('ciudadano', 'conductor'));

revoke all on public.reportes from anon;
revoke insert, update, delete on public.reportes from authenticated;
grant select, insert on public.reportes to authenticated;
grant update (estado) on public.reportes to authenticated;
drop policy if exists ecopillco_read_reports on public.reportes;
create policy ecopillco_read_reports on public.reportes for select to authenticated using (auth.uid() is not null);
drop policy if exists ecopillco_create_report on public.reportes;
create policy ecopillco_create_report on public.reportes for insert to authenticated
  with check (usuario_id = auth.uid() and estado = 'pendiente' and char_length(btrim(descripcion)) between 10 and 600);
drop policy if exists ecopillco_manage_reports on public.reportes;
create policy ecopillco_manage_reports on public.reportes for update to authenticated
  using (public.ecopillco_is_admin()) with check (public.ecopillco_is_admin());
-- Restrictive guards prevent older broad policies from allowing forged reports
-- or administrative status changes by other roles.
drop policy if exists ecopillco_report_insert_guard on public.reportes;
create policy ecopillco_report_insert_guard on public.reportes as restrictive for insert to authenticated
  with check (usuario_id = auth.uid() and estado = 'pendiente' and char_length(btrim(descripcion)) between 10 and 600);
drop policy if exists ecopillco_report_update_guard on public.reportes;
create policy ecopillco_report_update_guard on public.reportes as restrictive for update to authenticated
  using (public.ecopillco_is_admin()) with check (public.ecopillco_is_admin());

-- Support existing serial/bigserial IDs without assuming the reports ID type.
do $$
declare sequence_name text;
begin
  sequence_name := pg_get_serial_sequence('public.reportes', 'id');
  if sequence_name is not null then execute format('grant usage on sequence %s to authenticated', sequence_name); end if;
end $$;

notify pgrst, 'reload schema';
commit;

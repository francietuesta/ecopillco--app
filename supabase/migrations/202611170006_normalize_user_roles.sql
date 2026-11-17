-- Fix HTTP 500 on signup caused by the legacy usuarios_rol_check constraint.
-- Apply after 202611170005_fix_signup_trigger.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- Diagnosis from the SQL Editor:
--   23514 new row for relation "usuarios" violates check constraint "usuarios_rol_check"
--   DETAIL: Failing row contains (..., conductor, ...)
--
-- The legacy constraint rejects 'conductor'. This migration replaces it with a
-- case-insensitive allowlist built from the values already stored plus the
-- canonical ids used by the app. It never rewrites existing rows and never
-- assumes that rol is text, varchar or an enum, so it cannot fail because of a
-- custom role or a column type mismatch.
--
-- It also makes the RLS helpers compare roles case-insensitively; otherwise an
-- existing 'Administrador'/'Conductor' row is not recognized.

begin;

-- 1. Replace the legacy check with a case-insensitive allowlist -------------
do $$
declare allowed text;
begin
  select string_agg(quote_literal(value), ', ' order by value) into allowed
  from (
    select distinct lower(btrim(rol::text)) as value
    from public.usuarios
    where rol is not null
    union
    select unnest(array[
      'ciudadano', 'conductor', 'administrativo',
      'admin', 'administrador', 'recolector'
    ])
  ) roles;

  execute 'alter table public.usuarios drop constraint if exists usuarios_rol_check';
  execute format(
    'alter table public.usuarios add constraint usuarios_rol_check check (lower(btrim(rol::text)) in (%s))',
    allowed
  );
end $$;

-- 2. RLS helpers must ignore case and surrounding spaces --------------------
create or replace function public.ecopillco_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.usuarios
    where id = auth.uid()
      and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo')
  );
$$;
revoke all on function public.ecopillco_is_admin() from public, anon;
grant execute on function public.ecopillco_is_admin() to authenticated;

create or replace function public.ecopillco_is_field_operator()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(
    select 1 from public.usuarios
    where id = auth.uid()
      and lower(btrim(rol::text)) in ('conductor', 'admin', 'administrador', 'administrativo')
  );
$$;
revoke all on function public.ecopillco_is_field_operator() from public, anon;
grant execute on function public.ecopillco_is_field_operator() to authenticated;

-- 3. Signup trigger: the profile write must never block auth.users ----------
create or replace function public.ecopillco_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuarios (id, nombre, email, rol)
  select profile.id, profile.nombre, profile.email, profile.rol
  from jsonb_populate_record(null::public.usuarios, jsonb_build_object(
    'id', new.id,
    'nombre', coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Vecino'
    ),
    'email', new.email,
    -- Only public roles; populate_record also supports existing enum columns.
    'rol', case when new.raw_user_meta_data ->> 'rol' = 'conductor'
      then 'conductor' else 'ciudadano' end
  )) as profile
  where true
  on conflict (id) do nothing;
  return new;
exception when others then
  -- Never fail the Auth signup because of the public profile. The RPC
  -- ecopillco_ensure_public_profile() retries on the first login.
  raise warning 'EcoPillco: no se pudo crear el perfil de % (%): %', new.id, new.email, sqlerrm;
  return new;
end;
$$;

revoke all on function public.ecopillco_handle_new_user() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.ecopillco_handle_new_user() to supabase_auth_admin;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

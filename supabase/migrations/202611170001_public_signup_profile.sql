-- Apply once in the Supabase SQL Editor (or with your Supabase migration flow).
-- Requires the existing public.usuarios table used by this app:
-- id (uuid, primary key linked to auth.users.id), nombre, email, rol.
-- This file is idempotent: it can be re-run to install the trigger and to
-- backfill profiles for accounts that already exist in auth.users.
--
-- This trigger is necessary when Confirm email is enabled: signUp returns no
-- session, so an anonymous client cannot safely create its own profile row.
-- Auth and profile creation share a transaction; errors roll back registration.

begin;

create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text,
  rol text not null default 'ciudadano'
);

-- Older installations of usuarios were created without email.
alter table public.usuarios add column if not exists email text;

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
end;
$$;

comment on function public.ecopillco_handle_new_user() is
  'Creates the public.usuarios profile for a new auth.users row. Only ciudadano/conductor can come from signup metadata.';

revoke all on function public.ecopillco_handle_new_user() from public, anon, authenticated;

-- GoTrue inserts into auth.users as supabase_auth_admin on Supabase. The grant
-- is only defensive: triggers normally run as their owner.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.ecopillco_handle_new_user() to supabase_auth_admin;
  end if;
end $$;

-- Remove the previous trigger name used by earlier versions of this migration.
drop trigger if exists ecopillco_on_auth_signup on auth.users;
drop trigger if exists handle_new_user on auth.users;
create trigger handle_new_user
  after insert on auth.users
  for each row execute function public.ecopillco_handle_new_user();

-- Sync accounts that already exist in Auth but have no public profile yet.
-- Existing rows are never overwritten.
insert into public.usuarios (id, nombre, email, rol)
select profile.id, profile.nombre, profile.email, profile.rol
from auth.users as account
cross join lateral jsonb_populate_record(null::public.usuarios, jsonb_build_object(
  'id', account.id,
  'nombre', coalesce(
    nullif(btrim(account.raw_user_meta_data ->> 'nombre'), ''),
    nullif(btrim(account.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(account.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(split_part(coalesce(account.email, ''), '@', 1)), ''),
    'Vecino'
  ),
  'email', account.email,
  'rol', case when account.raw_user_meta_data ->> 'rol' = 'conductor'
    then 'conductor' else 'ciudadano' end
)) as profile
where true
on conflict (id) do nothing;

-- Superseded by public.handle_new_user(); safe to remove once its trigger is gone.
drop function if exists public.ecopillco_create_signup_profile();

notify pgrst, 'reload schema';

commit;

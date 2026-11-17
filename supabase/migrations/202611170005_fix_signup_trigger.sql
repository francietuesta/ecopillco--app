-- Fix the recurring HTTP 500 on public signup (Crear Cuenta).
-- Apply after 202611170002_module_one_access.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- Cause: the signup trigger inserts into public.usuarios with the four columns
-- the app uses (id, nombre, email, rol). Older installations of usuarios also
-- have NOT NULL columns such as distrito / created_at without a DEFAULT, so the
-- INSERT raised 23502 and GoTrue answered 500 "Database error saving new user".
--
-- Strategy:
--   1. Give those legacy columns safe defaults.
--   2. Recreate the trigger so a profile-write failure can never block the auth
--      user creation. The app repairs a missing profile on the next login.
-- After applying, review the Auth logs (GoTrue) to confirm the cause:
--   "Database error saving new user"  -> this migration fixes it.
--   "Error sending confirmation email" -> SMTP/mailer configuration.

begin;

-- 1. Legacy NOT NULL columns without defaults -------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'usuarios' and column_name = 'distrito'
  ) then
    execute 'update public.usuarios set distrito = ''Pillcomarca'' where distrito is null';
    execute 'alter table public.usuarios alter column distrito set default ''Pillcomarca''';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'usuarios' and column_name = 'created_at'
  ) then
    execute 'update public.usuarios set created_at = now() where created_at is null';
    execute 'alter table public.usuarios alter column created_at set default now()';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'usuarios' and column_name = 'email'
  ) then
    execute 'alter table public.usuarios alter column email drop not null';
  end if;
end $$;

-- 2. Signup trigger: profile write must never abort auth.users --------------
create or replace function public.ecopillco_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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
  exception when others then
    -- Never fail the Auth signup because of the public profile. The RPC
    -- ecopillco_ensure_public_profile() retries on the first login.
    raise warning 'EcoPillco: no se pudo crear el perfil de % (%): %', new.id, new.email, sqlerrm;
  end;
  return new;
end;
$$;

comment on function public.ecopillco_handle_new_user() is
  'Creates the public.usuarios profile for a new auth.users row. Never blocks signup; repairs happen on login.';

revoke all on function public.ecopillco_handle_new_user() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.ecopillco_handle_new_user() to supabase_auth_admin;
  end if;
end $$;

drop trigger if exists ecopillco_on_auth_signup on auth.users;
drop trigger if exists handle_new_user on auth.users;
create trigger handle_new_user
  after insert on auth.users
  for each row execute function public.ecopillco_handle_new_user();

notify pgrst, 'reload schema';
commit;

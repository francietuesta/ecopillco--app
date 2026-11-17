-- Apply once in the Supabase SQL Editor (or with your Supabase migration flow).
-- Requires the existing public.usuarios table used by this app:
-- id (uuid, primary key linked to auth.users.id), nombre, email, rol.
-- Keep your existing RLS policies; authenticated users must be able to read
-- their own usuarios row for the app's existing login flow.
--
-- This trigger is necessary when Confirm email is enabled: signUp returns no
-- session, so an anonymous client cannot safely create its own profile row.
-- Auth and profile creation share a transaction; errors roll back registration.

begin;

create or replace function public.ecopillco_create_signup_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuarios (id, nombre, email, rol)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''), 'Vecino'),
    new.email,
    -- Only the two publicly selectable roles may be created through signUp.
    -- An administrative role in user-supplied metadata is never trusted.
    case when new.raw_user_meta_data ->> 'rol' = 'conductor'
      then 'conductor' else 'ciudadano' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.ecopillco_create_signup_profile() from public, anon, authenticated;

drop trigger if exists ecopillco_on_auth_signup on auth.users;
create trigger ecopillco_on_auth_signup
  after insert on auth.users
  for each row execute function public.ecopillco_create_signup_profile();

commit;

-- Registro público solo para ciudadanos.
-- Apply after 202611170006_normalize_user_roles.sql and
-- 202611240005_admin_user_accounts.sql. Este archivo es idempotente.
--
-- Las cuentas de conductor y administrativo se crean únicamente desde el panel
-- administrativo (funciones `ecopillco_admin_create_user`). Un registro público
-- de Supabase Auth, aunque envíe `rol: "conductor"` en los metadatos, siempre
-- queda como ciudadano. Las cuentas creadas por el panel siguen funcionando
-- porque la RPC actualiza el rol después de crear el usuario en Auth.

begin;

create or replace function public.ecopillco_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuarios (id, nombre, email, rol)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
      'Vecino'
    ),
    new.email,
    'ciudadano'
  )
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

create or replace function public.ecopillco_ensure_public_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión';
  end if;

  insert into public.usuarios (id, nombre, email, rol)
  select
    account.id,
    coalesce(
      nullif(btrim(account.raw_user_meta_data ->> 'nombre'), ''),
      nullif(btrim(account.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(account.raw_user_meta_data ->> 'name'), ''),
      'Vecino'
    ),
    account.email,
    'ciudadano'
  from auth.users as account
  where account.id = auth.uid()
  on conflict (id) do nothing;
end;
$$;

revoke all on function public.ecopillco_ensure_public_profile() from public, anon;
grant execute on function public.ecopillco_ensure_public_profile() to authenticated;

-- A self-created profile can only be a citizen. Driver and administrative rows
-- are written by the admin RPC or a trusted database operator.
drop policy if exists ecopillco_create_profile on public.usuarios;
create policy ecopillco_create_profile on public.usuarios for insert to authenticated
  with check (id = auth.uid() and lower(btrim(rol::text)) = 'ciudadano');

drop policy if exists ecopillco_profile_insert_guard on public.usuarios;
create policy ecopillco_profile_insert_guard on public.usuarios as restrictive for insert to authenticated
  with check (id = auth.uid() and lower(btrim(rol::text)) = 'ciudadano');

notify pgrst, 'reload schema';
commit;

-- Administradores protegidos de EcoPillco.
-- Aplicar después de 202612060002_padron_house_coordinates.sql.
-- Este archivo es idempotente: se puede volver a ejecutar.
--
-- Protege a yespinoc@gmail.com y francietuesta1@gmail.com:
--   * No se pueden eliminar (ni su fila en usuarios ni su cuenta en auth.users).
--   * No se les puede cambiar el rol administrativo.
--   * No se les puede suspender.
--   * No se les puede cambiar el correo.
--   * Otro administrador no puede restablecerles la contraseña desde el panel.
--
-- La protección se aplica con triggers en public.usuarios y auth.users, además
-- de las funciones RPC del panel. Un propietario de la base de datos siempre
-- puede desactivar un trigger; eso no se puede impedir desde la aplicación.

begin;

-- 1. Quitar triggers anteriores para poder reparar el estado sin bloqueos -----
drop trigger if exists ecopillco_protect_admin_profile on public.usuarios;
drop trigger if exists ecopillco_protect_admin_auth on auth.users;
drop trigger if exists ecopillco_register_protected_admin on auth.users;

-- 2. Asegurar que las dos cuentas sean administradoras y estén activas -------
insert into public.usuarios (id, nombre, email, rol, activo)
select
  u.id,
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'nombre'), ''), 'Administrador'),
  u.email,
  'administrativo',
  true
from auth.users u
where lower(u.email) in ('yespinoc@gmail.com', 'francietuesta1@gmail.com')
on conflict (id) do update
set rol = 'administrativo',
    activo = true,
    email = excluded.email;

-- 3. Registro de administradores protegidos ----------------------------------
create table if not exists public.administradores_protegidos (
  user_id uuid primary key references auth.users(id) on delete restrict,
  email text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists administradores_protegidos_email_uidx
  on public.administradores_protegidos (lower(email));

alter table public.administradores_protegidos enable row level security;
revoke all on public.administradores_protegidos from anon, authenticated;

drop trigger if exists ecopillco_protect_admin_registry on public.administradores_protegidos;

insert into public.administradores_protegidos (user_id, email)
select u.id, lower(u.email)
from auth.users u
where lower(u.email) in ('yespinoc@gmail.com', 'francietuesta1@gmail.com')
on conflict (user_id) do nothing;

comment on table public.administradores_protegidos is
  'Administradores que no pueden ser eliminados, suspendidos ni degradados desde la app.';

-- 4. Utilidad interna ---------------------------------------------------------
create or replace function public.ecopillco_is_protected_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.administradores_protegidos where user_id = p_user_id
  );
$$;

revoke all on function public.ecopillco_is_protected_admin(uuid) from public, anon, authenticated;

-- 5. Protección de la fila en usuarios ---------------------------------------
create or replace function public.ecopillco_protect_admin_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.ecopillco_is_protected_admin(old.id) then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.rol is null
     or lower(btrim(new.rol::text)) not in ('admin', 'administrador', 'administrativo')
     or new.activo is distinct from true then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.ecopillco_protect_admin_profile() from public, anon, authenticated;

create trigger ecopillco_protect_admin_profile
  before update or delete on public.usuarios
  for each row execute function public.ecopillco_protect_admin_profile();

-- 6. Protección de la cuenta en auth.users -----------------------------------
create or replace function public.ecopillco_protect_admin_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.ecopillco_is_protected_admin(old.id) then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if new.email is distinct from old.email then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if new.banned_until is distinct from old.banned_until then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.ecopillco_protect_admin_auth() from public, anon, authenticated;

create trigger ecopillco_protect_admin_auth
  before update or delete on auth.users
  for each row execute function public.ecopillco_protect_admin_auth();

-- 7. Si las cuentas se crean después, se registran y nacen como admin --------
create or replace function public.ecopillco_register_protected_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(new.email, '')) in ('yespinoc@gmail.com', 'francietuesta1@gmail.com') then
    insert into public.administradores_protegidos (user_id, email)
    values (new.id, lower(new.email))
    on conflict (user_id) do nothing;

    insert into public.usuarios (id, nombre, email, rol, activo)
    values (
      new.id,
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''), 'Administrador'),
      new.email,
      'administrativo',
      true
    )
    on conflict (id) do update
    set rol = 'administrativo',
        activo = true,
        email = excluded.email;
  end if;
  return new;
end;
$$;

revoke all on function public.ecopillco_register_protected_admin() from public, anon, authenticated;

create trigger ecopillco_register_protected_admin
  after insert on auth.users
  for each row execute function public.ecopillco_register_protected_admin();

-- 8. Bloquear cambios directos al registro -----------------------------------
create or replace function public.ecopillco_protect_admin_registry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
end;
$$;

revoke all on function public.ecopillco_protect_admin_registry() from public, anon, authenticated;

create trigger ecopillco_protect_admin_registry
  before update or delete on public.administradores_protegidos
  for each row execute function public.ecopillco_protect_admin_registry();

-- 9. Panel: eliminar cuenta ---------------------------------------------------
create or replace function public.ecopillco_admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_otros_admins integer;
begin
  perform public.ecopillco_admin_guard();

  if public.ecopillco_is_protected_admin(p_user_id) then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'ACCION_SOBRE_TI_MISMO';
  end if;

  select rol::text into v_rol from public.usuarios where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;

  if public.ecopillco_normalize_role(v_rol) = 'administrativo' then
    select count(*) into v_otros_admins
    from public.usuarios
    where id <> p_user_id
      and activo
      and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo');
    if v_otros_admins = 0 then
      raise exception 'ULTIMO_ADMINISTRADOR';
    end if;
  end if;

  if to_regclass('public.registros_residuos') is not null then
    if exists (select 1 from public.registros_residuos where conductor_id = p_user_id) then
      raise exception 'TIENE_REGISTROS';
    end if;
  end if;
  if to_regclass('public.registros_campo') is not null then
    if exists (select 1 from public.registros_campo where conductor_id = p_user_id) then
      raise exception 'TIENE_REGISTROS';
    end if;
  end if;

  if to_regclass('public.reportes') is not null then
    update public.reportes set usuario_id = null where usuario_id = p_user_id;
  end if;
  if to_regclass('public.rutas') is not null then
    update public.rutas set recolector_id = null where recolector_id = p_user_id;
  end if;

  delete from public.usuarios where id = p_user_id;
  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;
end;
$$;

revoke all on function public.ecopillco_admin_delete_user(uuid) from public, anon;
grant execute on function public.ecopillco_admin_delete_user(uuid) to authenticated;

-- 10. Panel: cambiar rol -----------------------------------------------------
create or replace function public.ecopillco_admin_set_role(p_user_id uuid, p_rol text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text := public.ecopillco_normalize_role(p_rol);
  v_actual text;
  v_otros_admins integer;
begin
  perform public.ecopillco_admin_guard();

  if v_rol is null then
    raise exception 'ROL_INVALIDO';
  end if;

  select rol::text into v_actual from public.usuarios where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;

  if public.ecopillco_is_protected_admin(p_user_id)
     and lower(btrim(v_rol)) <> 'administrativo' then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if public.ecopillco_normalize_role(v_actual) = 'administrativo' and v_rol <> 'administrativo' then
    if p_user_id = auth.uid() then
      raise exception 'ACCION_SOBRE_TI_MISMO';
    end if;
    select count(*) into v_otros_admins
    from public.usuarios
    where id <> p_user_id
      and activo
      and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo');
    if v_otros_admins = 0 then
      raise exception 'ULTIMO_ADMINISTRADOR';
    end if;
  end if;

  update public.usuarios set rol = v_rol where id = p_user_id;
end;
$$;

revoke all on function public.ecopillco_admin_set_role(uuid, text) from public, anon;
grant execute on function public.ecopillco_admin_set_role(uuid, text) to authenticated;

-- 11. Panel: suspender o reactivar ------------------------------------------
create or replace function public.ecopillco_admin_set_active(p_user_id uuid, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_otros_admins integer;
begin
  perform public.ecopillco_admin_guard();

  if public.ecopillco_is_protected_admin(p_user_id) and not p_activo then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if p_user_id = auth.uid() and not p_activo then
    raise exception 'ACCION_SOBRE_TI_MISMO';
  end if;

  select rol::text into v_rol from public.usuarios where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;

  if not p_activo and public.ecopillco_normalize_role(v_rol) = 'administrativo' then
    select count(*) into v_otros_admins
    from public.usuarios
    where id <> p_user_id
      and activo
      and lower(btrim(rol::text)) in ('admin', 'administrador', 'administrativo');
    if v_otros_admins = 0 then
      raise exception 'ULTIMO_ADMINISTRADOR';
    end if;
  end if;

  update public.usuarios set activo = p_activo where id = p_user_id;

  update auth.users
  set banned_until = case when p_activo then null else now() + interval '100 years' end,
      updated_at = now()
  where id = p_user_id;
end;
$$;

revoke all on function public.ecopillco_admin_set_active(uuid, boolean) from public, anon;
grant execute on function public.ecopillco_admin_set_active(uuid, boolean) to authenticated;

-- 12. Panel: restablecer contraseña -----------------------------------------
create or replace function public.ecopillco_admin_reset_password(p_user_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ecopillco_admin_guard();

  if public.ecopillco_is_protected_admin(p_user_id)
     and p_user_id is distinct from auth.uid() then
    raise exception 'ADMIN_PROTEGIDO' using errcode = '42501';
  end if;

  if char_length(coalesce(p_password, '')) < 8 then
    raise exception 'CONTRASENA_CORTA';
  end if;

  update auth.users
  set encrypted_password = public.ecopillco_bcrypt(p_password),
      updated_at = now()
  where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;
end;
$$;

revoke all on function public.ecopillco_admin_reset_password(uuid, text) from public, anon;
grant execute on function public.ecopillco_admin_reset_password(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;

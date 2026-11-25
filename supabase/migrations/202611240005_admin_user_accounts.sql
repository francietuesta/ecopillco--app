-- Gestión de cuentas desde el panel administrativo.
-- Apply after 202611170006_normalize_user_roles.sql (roles en minúsculas) y
-- 202611240004_reports_help_merge.sql. Este archivo es idempotente.
--
-- El panel crea, elimina, cambia de rol, suspende y restablece la contraseña de
-- las cuentas reales de Supabase Auth. La clave pública (anon) no puede hacer
-- eso, por eso se usan funciones SECURITY DEFINER que exigen que quien llama
-- tenga rol administrativo. La contraseña se guarda con bcrypt, igual que
-- GoTrue, para que las credenciales sirvan de inmediato en el inicio de sesión.
--
-- Requisitos: ejecutar como propietario de las tablas (SQL Editor de Supabase).
-- Las cuentas nuevas quedan con el correo ya confirmado: el panel entrega las
-- credenciales en mano y no depende del servicio de correo.

begin;

-- 1. Estado de la cuenta ------------------------------------------------------
alter table public.usuarios add column if not exists activo boolean not null default true;
alter table public.usuarios alter column activo set default true;
update public.usuarios set activo = true where activo is null;

create index if not exists usuarios_rol_idx on public.usuarios (lower(btrim(rol::text)));

-- 2. bcrypt con la misma función que usa GoTrue ------------------------------
-- pgcrypto puede estar instalado en `extensions` (Supabase) o en otro esquema.
create schema if not exists extensions;
do $$
declare ext_schema text;
begin
  select n.nspname into ext_schema
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pgcrypto';

  if ext_schema is null then
    create extension pgcrypto with schema extensions;
    ext_schema := 'extensions';
  end if;

  execute format($fmt$
    create or replace function public.ecopillco_bcrypt(p_password text)
    returns text
    language sql
    security definer
    set search_path = ''
    as $body$ select %1$I.crypt(p_password, %1$I.gen_salt('bf', 10)) $body$;
  $fmt$, ext_schema);
end $$;

revoke all on function public.ecopillco_bcrypt(text) from public, anon, authenticated;

-- 3. Utilidades internas ------------------------------------------------------
create or replace function public.ecopillco_normalize_role(p_rol text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(btrim(coalesce(p_rol, '')))
    when 'admin' then 'administrativo'
    when 'administrador' then 'administrativo'
    when 'administrativo' then 'administrativo'
    when 'conductor' then 'conductor'
    when 'recolector' then 'conductor'
    when 'ciudadano' then 'ciudadano'
    else null
  end;
$$;
revoke all on function public.ecopillco_normalize_role(text) from public, anon, authenticated;

-- Solo un administrador activo puede gestionar cuentas.
create or replace function public.ecopillco_admin_guard()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.ecopillco_is_admin() then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;
  if exists (select 1 from public.usuarios where id = auth.uid() and not activo) then
    raise exception 'CUENTA_SUSPENDIDA' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.ecopillco_admin_guard() from public, anon, authenticated;

-- 4. Crear cuenta -------------------------------------------------------------
create or replace function public.ecopillco_admin_create_user(
  p_email text,
  p_password text,
  p_nombre text,
  p_rol text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_rol text := public.ecopillco_normalize_role(p_rol);
  v_id uuid := gen_random_uuid();
  v_instance uuid;
  v_identity_type text;
begin
  perform public.ecopillco_admin_guard();

  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' then
    raise exception 'CORREO_INVALIDO';
  end if;
  if char_length(coalesce(p_password, '')) < 8 then
    raise exception 'CONTRASENA_CORTA';
  end if;
  if v_nombre = '' or char_length(v_nombre) > 150 then
    raise exception 'NOMBRE_INVALIDO';
  end if;
  if v_rol is null then
    raise exception 'ROL_INVALIDO';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'CORREO_YA_REGISTRADO';
  end if;

  select instance_id into v_instance from auth.users where instance_id is not null limit 1;
  v_instance := coalesce(v_instance, '00000000-0000-0000-0000-000000000000'::uuid);

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_instance, v_id, 'authenticated', 'authenticated', v_email,
    public.ecopillco_bcrypt(p_password), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
    jsonb_build_object('nombre', v_nombre, 'rol', v_rol),
    now(), now(), '', '', '', ''
  );

  -- El id de auth.identities cambió de text a uuid entre versiones de GoTrue.
  select format_type(a.atttypid, a.atttypmod) into v_identity_type
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'auth' and c.relname = 'identities' and a.attname = 'id';

  if v_identity_type = 'uuid' then
    insert into auth.identities (
      id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      v_id, v_id::text, v_id,
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now()
    );
  else
    insert into auth.identities (
      id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      v_id::text, v_id::text, v_id,
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end if;

  -- El trigger handle_new_user crea la fila con rol público; aquí se fija el
  -- rol elegido (incluido administrativo) y el estado activo.
  insert into public.usuarios (id, nombre, email, rol, activo)
  values (v_id, v_nombre, v_email, v_rol, true)
  on conflict (id) do update
    set nombre = excluded.nombre, email = excluded.email, rol = excluded.rol, activo = true;

  return v_id;
exception
  when unique_violation then
    raise exception 'CORREO_YA_REGISTRADO';
end;
$$;

-- 5. Eliminar cuenta ----------------------------------------------------------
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

  -- Los registros operativos se borrarían en cascada: mejor suspender.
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

  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;
end;
$$;

-- 6. Cambiar rol --------------------------------------------------------------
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

-- 7. Suspender o reactivar ----------------------------------------------------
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

  -- GoTrue rechaza el acceso mientras banned_until esté en el futuro.
  update auth.users
  set banned_until = case when p_activo then null else now() + interval '100 years' end,
      updated_at = now()
  where id = p_user_id;
end;
$$;

-- 8. Restablecer contraseña ---------------------------------------------------
create or replace function public.ecopillco_admin_reset_password(p_user_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ecopillco_admin_guard();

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

-- 9. Permisos: solo cuentas autenticadas; cada función valida el rol admin ----
revoke all on function public.ecopillco_admin_create_user(text, text, text, text) from public, anon;
revoke all on function public.ecopillco_admin_delete_user(uuid) from public, anon;
revoke all on function public.ecopillco_admin_set_role(uuid, text) from public, anon;
revoke all on function public.ecopillco_admin_set_active(uuid, boolean) from public, anon;
revoke all on function public.ecopillco_admin_reset_password(uuid, text) from public, anon;

grant execute on function public.ecopillco_admin_create_user(text, text, text, text) to authenticated;
grant execute on function public.ecopillco_admin_delete_user(uuid) to authenticated;
grant execute on function public.ecopillco_admin_set_role(uuid, text) to authenticated;
grant execute on function public.ecopillco_admin_set_active(uuid, boolean) to authenticated;
grant execute on function public.ecopillco_admin_reset_password(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;

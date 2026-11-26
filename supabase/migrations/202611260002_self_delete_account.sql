-- Eliminación de la propia cuenta desde la app (requisito de Google Play).
--
-- Hasta ahora solo el panel administrativo podía borrar cuentas con
-- public.ecopillco_admin_delete_user. Esta función hace lo mismo, pero para el
-- usuario autenticado sobre sí mismo, sin pedir rol administrativo.
--
-- Reglas:
--  * Un administrativo no puede borrarse a sí mismo: lo hace otro administrador
--    para no dejar al distrito sin acceso al panel.
--  * Si el usuario tiene registros operativos (conductores), la cuenta no se
--    borra automáticamente: esos registros son archivo municipal y la columna
--    conductor_id es NOT NULL. El caso se coordina por correo.
--  * Los reportes y rutas del usuario se desvinculan para conservar el
--    historial del distrito sin datos personales.
--
-- Este archivo es idempotente: se puede volver a ejecutar.

begin;

create or replace function public.ecopillco_delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rol text;
begin
  if v_uid is null then
    raise exception 'SESION_REQUERIDA';
  end if;

  select rol::text into v_rol from public.usuarios where id = v_uid;

  if public.ecopillco_normalize_role(v_rol) = 'administrativo' then
    raise exception 'ADMIN_NO_AUTOELIMINABLE';
  end if;

  -- Los registros operativos se borrarían en cascada: en ese caso se coordina
  -- por correo para no perder el archivo del distrito.
  if to_regclass('public.registros_residuos') is not null then
    if exists (select 1 from public.registros_residuos where conductor_id = v_uid) then
      raise exception 'TIENE_REGISTROS';
    end if;
  end if;
  if to_regclass('public.registros_campo') is not null then
    if exists (select 1 from public.registros_campo where conductor_id = v_uid) then
      raise exception 'TIENE_REGISTROS';
    end if;
  end if;
  if to_regclass('public.registros_pesaje') is not null then
    if exists (select 1 from public.registros_pesaje where conductor_id = v_uid) then
      raise exception 'TIENE_REGISTROS';
    end if;
  end if;

  -- Desvincular el historial que debe conservarse sin atribución.
  if to_regclass('public.reportes') is not null then
    update public.reportes set usuario_id = null where usuario_id = v_uid;
  end if;
  if to_regclass('public.rutas') is not null then
    update public.rutas set recolector_id = null where recolector_id = v_uid;
  end if;

  -- El perfil público no tiene ON DELETE CASCADE: se elimina primero.
  delete from public.usuarios where id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.ecopillco_delete_my_account() from public, anon;
grant execute on function public.ecopillco_delete_my_account() to authenticated;

notify pgrst, 'reload schema';
commit;

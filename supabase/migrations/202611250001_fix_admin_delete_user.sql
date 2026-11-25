-- Corrige la eliminación de cuentas del panel administrativo.
-- En instalaciones antiguas, public.usuarios referencia auth.users sin
-- ON DELETE CASCADE, y reportes/rutas tampoco tienen ON DELETE SET NULL.
-- Por eso el borrado fallaba con 23503 (usuarios_id_fkey).
--
-- El historial del distrito no se pierde: los reportes y las rutas del usuario
-- se desvinculan (usuario_id / recolector_id = null) antes de borrar la cuenta.
-- Este archivo es idempotente: se puede volver a ejecutar.

begin;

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

  -- Desvincular el historial que debe conservarse sin atribución.
  if to_regclass('public.reportes') is not null then
    update public.reportes set usuario_id = null where usuario_id = p_user_id;
  end if;
  if to_regclass('public.rutas') is not null then
    update public.rutas set recolector_id = null where recolector_id = p_user_id;
  end if;

  -- El perfil público no tiene ON DELETE CASCADE: se elimina primero.
  delete from public.usuarios where id = p_user_id;
  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'USUARIO_NO_ENCONTRADO';
  end if;
end;
$$;

revoke all on function public.ecopillco_admin_delete_user(uuid) from public, anon;
grant execute on function public.ecopillco_admin_delete_user(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

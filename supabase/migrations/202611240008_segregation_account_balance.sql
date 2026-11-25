-- Saldo ecológico del vecino: vinculación de la cuenta con su código ECO-SEG.
-- Apply after 202611240002_segregation_qr.sql and 202611170002_module_one_access.sql.
-- This file is idempotent: it can be re-run safely.
--
-- The driver already stores segregation deliveries in registros_residuos with
-- tipo_registro = 'segregacion' and codigo_segregacion. This migration:
--   1. Adds usuarios.codigo_segregacion (one active code per citizen account).
--   2. Lets a citizen claim an active code from codigos_segregacion.
--   3. Lets a citizen read only the segregation rows of the claimed code.
--
-- The balance itself is computed by the app from peso_kg, estado_material and
-- the provisional eco-point rule. No monetary value is stored here.

begin;

alter table public.usuarios add column if not exists codigo_segregacion text;

alter table public.usuarios drop constraint if exists usuarios_codigo_segregacion_formato;
alter table public.usuarios add constraint usuarios_codigo_segregacion_formato
  check (codigo_segregacion is null or codigo_segregacion ~ '^ECO-SEG-[0-9]{4}$');

create unique index if not exists usuarios_codigo_segregacion_uidx
  on public.usuarios (codigo_segregacion)
  where codigo_segregacion is not null;

-- Reads the code of the caller without depending on the usuarios RLS policy.
create or replace function public.ecopillco_my_segregation_code()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.codigo_segregacion
  from public.usuarios u
  where u.id = auth.uid()
  limit 1;
$$;
revoke all on function public.ecopillco_my_segregation_code() from public, anon;
grant execute on function public.ecopillco_my_segregation_code() to authenticated;

-- Claims an issued code. The code must exist, be active and not belong to
-- another account. Re-running with the same code is safe.
create or replace function public.ecopillco_link_segregation_code(p_codigo text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
begin
  if v_user is null then
    raise exception 'SESION_REQUERIDA' using errcode = '42501';
  end if;

  if v_codigo !~ '^ECO-SEG-[0-9]{4}$' then
    raise exception 'CODIGO_INVALIDO' using errcode = '22023';
  end if;

  if not exists (select 1 from public.usuarios where id = v_user) then
    raise exception 'CUENTA_NO_ENCONTRADA' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.codigos_segregacion
    where codigo = v_codigo and activo
  ) then
    raise exception 'CODIGO_NO_REGISTRADO' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.usuarios
    where codigo_segregacion = v_codigo and id <> v_user
  ) then
    raise exception 'CODIGO_YA_VINCULADO' using errcode = '23505';
  end if;

  update public.usuarios
  set codigo_segregacion = v_codigo
  where id = v_user;

  return v_codigo;
end;
$$;
revoke all on function public.ecopillco_link_segregation_code(text) from public, anon;
grant execute on function public.ecopillco_link_segregation_code(text) to authenticated;

create or replace function public.ecopillco_unlink_segregation_code()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'SESION_REQUERIDA' using errcode = '42501';
  end if;

  update public.usuarios
  set codigo_segregacion = null
  where id = auth.uid();
end;
$$;
revoke all on function public.ecopillco_unlink_segregation_code() from public, anon;
grant execute on function public.ecopillco_unlink_segregation_code() to authenticated;

-- Citizens may read the segregation rows of their own code. The original
-- conductor/admin policy stays permissive (policies are ORed); the restrictive
-- guard is extended so it does not block this new case.
drop policy if exists ecopillco_read_my_segregation on public.registros_residuos;
create policy ecopillco_read_my_segregation on public.registros_residuos
  for select to authenticated
  using (
    tipo_registro = 'segregacion'
    and codigo_segregacion <> ''
    and codigo_segregacion = public.ecopillco_my_segregation_code()
  );

drop policy if exists ecopillco_waste_select_guard on public.registros_residuos;
create policy ecopillco_waste_select_guard on public.registros_residuos as restrictive for select to authenticated
  using (
    conductor_id = auth.uid()
    or public.ecopillco_is_admin()
    or (
      tipo_registro = 'segregacion'
      and codigo_segregacion <> ''
      and codigo_segregacion = public.ecopillco_my_segregation_code()
    )
  );

notify pgrst, 'reload schema';
commit;

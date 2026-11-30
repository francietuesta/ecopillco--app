-- Datos personales del ciudadano en el registro público.
-- Apply after 202611260001_public_signup_citizen_only.sql. Idempotente.
--
-- El formulario "Crear Cuenta" envía dni, fecha_nacimiento, telefono,
-- departamento, provincia y distrito en los metadatos de auth.signUp. El
-- trigger handle_new_user copia esos valores a public.usuarios, también cuando
-- la confirmación por correo deja la sesión sin abrir. El panel administrativo
-- los muestra en "Cuentas del distrito".
--
-- Las columnas admiten NULL para no romper las cuentas creadas desde el panel
-- ni los perfiles anteriores a este formulario.

begin;

-- 1. Columnas y formatos mínimos ---------------------------------------------
alter table public.usuarios add column if not exists dni text;
alter table public.usuarios add column if not exists fecha_nacimiento date;
alter table public.usuarios add column if not exists telefono text;
alter table public.usuarios add column if not exists departamento text;
alter table public.usuarios add column if not exists provincia text;
alter table public.usuarios add column if not exists distrito text;

alter table public.usuarios drop constraint if exists usuarios_dni_formato;
alter table public.usuarios add constraint usuarios_dni_formato
  check (dni is null or dni ~ '^[0-9]{8}$');

alter table public.usuarios drop constraint if exists usuarios_telefono_formato;
alter table public.usuarios add constraint usuarios_telefono_formato
  check (telefono is null or telefono ~ '^9[0-9]{8}$');

create index if not exists usuarios_dni_idx on public.usuarios (dni);

-- 2. Trigger de alta ---------------------------------------------------------
-- Primero crea el perfil base. Los datos personales se actualizan en un bloque
-- aparte: si una restricción antigua los rechaza, la cuenta de Auth y el perfil
-- base siguen creándose y el inicio de sesión no se rompe.
create or replace function public.ecopillco_handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_fecha date;
begin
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
  exception when others then
    raise warning 'EcoPillco: no se pudo crear el perfil de %: %', new.id, sqlerrm;
    return new;
  end;

  begin
    v_fecha := nullif(btrim(new.raw_user_meta_data ->> 'fecha_nacimiento'), '')::date;
  exception when others then
    v_fecha := null;
  end;

  begin
    update public.usuarios set
      dni = case
        when (new.raw_user_meta_data ->> 'dni') ~ '^[0-9]{8}$'
          then new.raw_user_meta_data ->> 'dni'
        else dni
      end,
      fecha_nacimiento = coalesce(v_fecha, fecha_nacimiento),
      telefono = case
        when (new.raw_user_meta_data ->> 'telefono') ~ '^9[0-9]{8}$'
          then new.raw_user_meta_data ->> 'telefono'
        else telefono
      end,
      departamento = coalesce(nullif(btrim(new.raw_user_meta_data ->> 'departamento'), ''), departamento),
      provincia = coalesce(nullif(btrim(new.raw_user_meta_data ->> 'provincia'), ''), provincia),
      distrito = coalesce(nullif(btrim(new.raw_user_meta_data ->> 'distrito'), ''), distrito)
    where id = new.id;
  exception when others then
    raise warning 'EcoPillco: no se pudieron guardar los datos del ciudadano de %: %', new.id, sqlerrm;
  end;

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

drop trigger if exists ecopillco_on_auth_signup on auth.users;
drop trigger if exists handle_new_user on auth.users;
create trigger handle_new_user
  after insert on auth.users
  for each row execute function public.ecopillco_handle_new_user();

-- 3. Reparación del perfil al iniciar sesión --------------------------------
create or replace function public.ecopillco_ensure_public_profile()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_fecha date;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión';
  end if;

  insert into public.usuarios (id, nombre, email, rol)
  select
    a.id,
    coalesce(nullif(btrim(a.raw_user_meta_data ->> 'nombre'), ''), 'Vecino'),
    a.email,
    'ciudadano'
  from auth.users a
  where a.id = auth.uid()
  on conflict (id) do nothing;

  begin
    select nullif(btrim(a.raw_user_meta_data ->> 'fecha_nacimiento'), '')::date
    into v_fecha
    from auth.users a
    where a.id = auth.uid();
  exception when others then
    v_fecha := null;
  end;

  begin
    update public.usuarios u set
      dni = case
        when (a.raw_user_meta_data ->> 'dni') ~ '^[0-9]{8}$'
          then a.raw_user_meta_data ->> 'dni'
        else u.dni
      end,
      fecha_nacimiento = coalesce(v_fecha, u.fecha_nacimiento),
      telefono = case
        when (a.raw_user_meta_data ->> 'telefono') ~ '^9[0-9]{8}$'
          then a.raw_user_meta_data ->> 'telefono'
        else u.telefono
      end,
      departamento = coalesce(nullif(btrim(a.raw_user_meta_data ->> 'departamento'), ''), u.departamento),
      provincia = coalesce(nullif(btrim(a.raw_user_meta_data ->> 'provincia'), ''), u.provincia),
      distrito = coalesce(nullif(btrim(a.raw_user_meta_data ->> 'distrito'), ''), u.distrito)
    from auth.users a
    where u.id = auth.uid() and a.id = u.id;
  exception when others then
    raise warning 'EcoPillco: no se pudieron reparar los datos del ciudadano de %: %', auth.uid(), sqlerrm;
  end;
end;
$$;

revoke all on function public.ecopillco_ensure_public_profile() from public, anon;
grant execute on function public.ecopillco_ensure_public_profile() to authenticated;

-- 4. Permisos del perfil propio ---------------------------------------------
-- La app puede completar su propio perfil cuando el trigger no llegó a
-- ejecutarse. Las políticas RLS siguen limitando la fila al propio usuario y al
-- rol ciudadano.
grant insert (dni, fecha_nacimiento, telefono, departamento, provincia, distrito)
  on public.usuarios to authenticated;

notify pgrst, 'reload schema';
commit;

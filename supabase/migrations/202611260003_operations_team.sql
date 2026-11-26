-- Equipo operativo del distrito (titulares y auxiliares de recolección).
-- Aplicar después de 202611170002_module_one_access.sql (usa ecopillco_is_admin).
-- Este archivo es idempotente: se puede volver a ejecutar sin duplicar filas.

begin;

create table if not exists public.equipo_operativo (
  id uuid primary key default gen_random_uuid(),
  nombre text not null default '',
  celular text not null default '',
  vehiculo text not null default '',
  rol text not null default 'titular'
    check (rol in ('titular', 'auxiliar', 'titular_auxiliar')),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.equipo_operativo drop constraint if exists equipo_operativo_nombre_len;
alter table public.equipo_operativo add constraint equipo_operativo_nombre_len
  check (char_length(btrim(nombre)) between 3 and 150);

alter table public.equipo_operativo drop constraint if exists equipo_operativo_celular_len;
alter table public.equipo_operativo add constraint equipo_operativo_celular_len
  check (char_length(btrim(celular)) between 6 and 30);

alter table public.equipo_operativo drop constraint if exists equipo_operativo_vehiculo_len;
alter table public.equipo_operativo add constraint equipo_operativo_vehiculo_len
  check (char_length(btrim(vehiculo)) between 1 and 120);

create index if not exists equipo_operativo_listado_idx
  on public.equipo_operativo (activo, rol, nombre);

create or replace function public.ecopillco_touch_equipo()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_equipo() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_equipo on public.equipo_operativo;
create trigger ecopillco_touch_equipo
  before update on public.equipo_operativo
  for each row execute function public.ecopillco_touch_equipo();

alter table public.equipo_operativo enable row level security;

revoke all on public.equipo_operativo from anon, authenticated;
grant select on public.equipo_operativo to authenticated;
grant insert, update, delete on public.equipo_operativo to authenticated;

drop policy if exists ecopillco_read_equipo_operativo on public.equipo_operativo;
create policy ecopillco_read_equipo_operativo on public.equipo_operativo
  for select to authenticated
  using (true);

drop policy if exists ecopillco_manage_equipo_operativo on public.equipo_operativo;
create policy ecopillco_manage_equipo_operativo on public.equipo_operativo
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

-- Personal inicial entregado por la municipalidad. El panel puede editarlo,
-- agregar más integrantes o darlos de baja sin borrar el historial.
insert into public.equipo_operativo (id, nombre, celular, vehiculo, rol, activo)
values
  ('44444444-4444-4444-8444-444444444401', 'YENSON GUTIERREZ ROMERO', '967 758 396',
   'CAMION HINNO EAF-022', 'titular', true),
  ('44444444-4444-4444-8444-444444444402', 'ENER GOMEZ RIVERA', '931 690 523',
   'CAMION JACC – ARP-764', 'titular', true),
  ('44444444-4444-4444-8444-444444444403', 'ANTOFELIX CHAMORRO ESPINOZA', '962 303 478',
   'TRIMOTO YANSUMI EX1711', 'titular_auxiliar', true),
  ('44444444-4444-4444-8444-444444444404', 'WILLIM JUANCHO ABEL', '925 349 875',
   'TRIMOTO YANSUMI EX1711', 'auxiliar', true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;

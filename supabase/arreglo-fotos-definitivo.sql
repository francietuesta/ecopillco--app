-- Arreglo de fotos SIN dependencias · EcoPillco
-- Ejecutar en Supabase (el proyecto de supabase.ecopillco.com) → SQL Editor.
-- No usa funciones personalizadas: no debería fallar.

begin;

-- 1) Buckets públicos
insert into storage.buckets (id, name, public)
values
  ('reportes', 'reportes', true),
  ('evidencias', 'evidencias', true),
  ('campanas', 'campanas', true),
  ('novedades', 'novedades', true),
  ('avisos', 'avisos', true),
  ('incidencias', 'incidencias', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
where id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias');

-- 2) Permisos de Storage (subida abierta temporal)
drop policy if exists ecopillco_photos_read on storage.objects;
create policy ecopillco_photos_read on storage.objects for select
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_insert on storage.objects;
create policy ecopillco_photos_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_update on storage.objects;
create policy ecopillco_photos_update on storage.objects for update to anon, authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'))
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_delete on storage.objects;
create policy ecopillco_photos_delete on storage.objects for delete to authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

-- 3) Tabla de beneficios (no existía)
create table if not exists public.campanas_beneficios (
  id uuid primary key default gen_random_uuid(),
  comercio text not null,
  descuento text not null,
  descripcion text not null default '',
  categoria text not null default 'comercios'
    check (categoria in ('comercios', 'servicios', 'eventos')),
  distrito text not null default 'Pillcomarca',
  vigencia_inicio date not null default current_date,
  vigencia_fin date not null default current_date,
  codigo text not null default '',
  imagen_url text,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.campanas_beneficios enable row level security;
grant select on public.campanas_beneficios to anon, authenticated;
grant insert, update, delete on public.campanas_beneficios to authenticated;

drop policy if exists ecopillco_read_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_read_benefit_campaigns on public.campanas_beneficios
  for select to anon, authenticated using (true);

drop policy if exists ecopillco_manage_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_manage_benefit_campaigns on public.campanas_beneficios
  for all to authenticated using (true) with check (true);

-- 4) Tabla de incidencias (si faltaba)
create table if not exists public.incidencias (
  id uuid primary key,
  conductor_id uuid not null references auth.users(id) on delete cascade,
  conductor_nombre text not null default '',
  tipo text not null default 'otro'
    check (tipo in ('obstruccion_vial', 'rechazo_material', 'falla_mecanica', 'otro')),
  descripcion text not null default '',
  latitud double precision not null default 0,
  longitud double precision not null default 0,
  precision_gps double precision,
  foto_url text,
  created_at timestamptz not null default now()
);

alter table public.incidencias enable row level security;
grant select, insert, update on public.incidencias to authenticated;

drop policy if exists ecopillco_incidencias_all on public.incidencias;
create policy ecopillco_incidencias_all on public.incidencias
  for all to authenticated using (true) with check (true);

-- 5) Columnas de imagen que falten
do $$
begin
  if to_regclass('public.reportes') is not null then
    execute 'alter table public.reportes add column if not exists volumen text';
    execute 'alter table public.reportes add column if not exists tipo_desecho text';
    execute 'alter table public.reportes add column if not exists foto_url text';
    execute 'alter table public.reportes add column if not exists rol text not null default ''ciudadano''';
    execute 'alter table public.reportes add column if not exists estado text not null default ''pendiente''';
    execute 'grant update (volumen, tipo_desecho, foto_url) on public.reportes to authenticated';
  end if;
  if to_regclass('public.solicitudes_ayuda') is not null then
    execute 'alter table public.solicitudes_ayuda add column if not exists imagen_url text';
    execute 'alter table public.solicitudes_ayuda add column if not exists rol text default ''ciudadano''';
    execute 'alter table public.solicitudes_ayuda add column if not exists latitud double precision';
    execute 'alter table public.solicitudes_ayuda add column if not exists longitud double precision';
  end if;
  if to_regclass('public.registros_campo') is not null then
    execute 'alter table public.registros_campo add column if not exists evidencia_url text';
    execute 'alter table public.registros_campo add column if not exists atendido boolean not null default false';
  end if;
  if to_regclass('public.registros_residuos') is not null then
    execute 'alter table public.registros_residuos add column if not exists evidencia_url text';
  end if;
  if to_regclass('public.notificaciones') is not null then
    execute 'alter table public.notificaciones add column if not exists imagen_url text';
    execute 'alter table public.notificaciones add column if not exists banner boolean not null default false';
    execute 'alter table public.notificaciones add column if not exists banner_ubicacion text';
  end if;
  if to_regclass('public.novedades') is not null then
    execute 'alter table public.novedades add column if not exists imagen_url text';
  end if;
  if to_regclass('public.campanas_popup') is not null then
    execute 'alter table public.campanas_popup add column if not exists imagen_url text';
  end if;
end $$;

-- 6) Limpiar URLs locales muertas
do $$
declare r record;
begin
  for r in
    select table_name, column_name from information_schema.columns
    where table_schema = 'public'
      and column_name in ('imagen_url', 'foto_url', 'evidencia_url', 'image_url')
  loop
    execute format('update public.%I set %I = null where %I ~* ''^(blob|file|content):''',
      r.table_name, r.column_name, r.column_name);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

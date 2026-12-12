-- Fotos en TODAS las secciones · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Idempotente: se puede volver a ejecutar.
--
-- Deja listo: novedades, avisos, campañas de beneficios, pop-ups, alertas,
-- centro de ayuda, registros de campo, tipificación e incidencias.
-- También limpia URLs locales muertas (blob:/file:/content:) que rompen las
-- imágenes en otros dispositivos.

begin;

/* =========================================================================
 * 1. Campañas de beneficios (tabla que faltaba)
 * ========================================================================= */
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
  updated_at timestamptz not null default now(),
  constraint campanas_beneficios_comercio_len
    check (char_length(btrim(comercio)) between 2 and 120),
  constraint campanas_beneficios_descuento_len
    check (char_length(btrim(descuento)) between 2 and 60),
  constraint campanas_beneficios_descripcion_len
    check (char_length(descripcion) <= 500),
  constraint campanas_beneficios_distrito_len
    check (char_length(btrim(distrito)) between 1 and 60),
  constraint campanas_beneficios_fechas_validas
    check (vigencia_fin >= vigencia_inicio),
  constraint campanas_beneficios_codigo_len
    check (char_length(codigo) <= 60)
);

create index if not exists campanas_beneficios_vigencia_idx
  on public.campanas_beneficios (activa, vigencia_inicio, vigencia_fin);
create index if not exists campanas_beneficios_distrito_idx
  on public.campanas_beneficios (distrito, activa);

create or replace function public.ecopillco_touch_campana_beneficio()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_campana_beneficio() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_campana_beneficio on public.campanas_beneficios;
create trigger ecopillco_touch_campana_beneficio
  before update on public.campanas_beneficios
  for each row execute function public.ecopillco_touch_campana_beneficio();

alter table public.campanas_beneficios enable row level security;
revoke all on public.campanas_beneficios from anon, authenticated;
grant select on public.campanas_beneficios to anon, authenticated;
grant insert, update, delete on public.campanas_beneficios to authenticated;

drop policy if exists ecopillco_read_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_read_benefit_campaigns on public.campanas_beneficios
  for select to anon, authenticated using (true);

drop policy if exists ecopillco_manage_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_manage_benefit_campaigns on public.campanas_beneficios
  for all to authenticated
  using (public.ecopillco_has_permission('campanas'))
  with check (public.ecopillco_has_permission('campanas'));

insert into public.campanas_beneficios
  (id, comercio, descuento, descripcion, categoria, distrito,
   vigencia_inicio, vigencia_fin, codigo, activa)
values
  ('55555555-5555-4555-8555-555555555501', 'EcoMarket Los Pinos', '15% OFF',
   'En productos ecológicos y biodegradables.', 'comercios', 'Pillcomarca',
   current_date - 15, current_date + 45, 'ECO-PINOS-15', true),
  ('55555555-5555-4555-8555-555555555502', 'LavaCar El Trébol', '20% OFF',
   'Lavado ecológico vehicular con ahorro de agua.', 'servicios', 'Pillcomarca',
   current_date - 15, current_date + 30, 'TREBOL-20OFF', true),
  ('55555555-5555-4555-8555-555555555503', 'Feria Verde Municipal', 'Ingreso libre',
   'Intercambia botellas plásticas por plantas y abono orgánico.', 'eventos', 'Huánuco',
   current_date - 5, current_date + 20, 'FERIA-VERDE-2026', true),
  ('55555555-5555-4555-8555-555555555504', 'Café Orgánico Pillco', '10% OFF',
   'En bebidas calientes presentando tu constancia de reciclaje.', 'comercios', 'Pillcomarca',
   current_date - 15, current_date + 60, 'CAFE-VERDE-10', true)
on conflict (id) do nothing;

/* =========================================================================
 * 2. Columnas de imagen que falten en las demás secciones
 * ========================================================================= */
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

/* =========================================================================
 * 3. Incidencias de conductores
 * ========================================================================= */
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
  created_at timestamptz not null default now(),
  constraint incidencias_descripcion_len check (char_length(descripcion) <= 2000)
);

alter table public.incidencias enable row level security;
grant select, insert, update on public.incidencias to authenticated;

drop policy if exists ecopillco_incidencias_select on public.incidencias;
create policy ecopillco_incidencias_select on public.incidencias
  for select to authenticated
  using (public.ecopillco_is_admin() or conductor_id = auth.uid());

drop policy if exists ecopillco_incidencias_insert on public.incidencias;
create policy ecopillco_incidencias_insert on public.incidencias
  for insert to authenticated
  with check (public.ecopillco_is_admin() or conductor_id = auth.uid());

drop policy if exists ecopillco_incidencias_update on public.incidencias;
create policy ecopillco_incidencias_update on public.incidencias
  for update to authenticated
  using (public.ecopillco_is_admin() or conductor_id = auth.uid())
  with check (public.ecopillco_is_admin() or conductor_id = auth.uid());

/* =========================================================================
 * 4. Storage: buckets y permisos de subida
 * ========================================================================= */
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

drop policy if exists ecopillco_photos_read on storage.objects;
create policy ecopillco_photos_read on storage.objects for select
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_insert on storage.objects;
drop policy if exists ecopillco_evidence_insert on storage.objects;
drop policy if exists ecopillco_campaign_banner_insert on storage.objects;
drop policy if exists ecopillco_notice_image_insert on storage.objects;
drop policy if exists ecopillco_news_image_insert on storage.objects;
drop policy if exists ecopillco_dashboard_images_insert on storage.objects;
drop policy if exists ecopillco_storage_insert_own on storage.objects;
drop policy if exists ecopillco_support_photo_insert on storage.objects;

create policy ecopillco_photos_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_update on storage.objects;
create policy ecopillco_photos_update on storage.objects for update to authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'))
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_delete on storage.objects;
create policy ecopillco_photos_delete on storage.objects for delete to authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

create policy ecopillco_support_photo_insert on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'evidencias'
    and (storage.foldername(name))[1] = 'soporte'
  );

/* =========================================================================
 * 5. Limpiar URLs locales muertas (blob:/file:/content:)
 * ========================================================================= */
do $$
declare
  r record;
begin
  for r in
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name in ('imagen_url', 'foto_url', 'evidencia_url', 'image_url')
  loop
    execute format(
      'update public.%I set %I = null where %I ~* ''^(blob|file|content):''',
      r.table_name, r.column_name, r.column_name
    );
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

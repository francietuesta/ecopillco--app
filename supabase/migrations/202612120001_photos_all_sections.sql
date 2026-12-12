-- Fotos en todas las secciones · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → pegar → Run.
-- Idempotente: se puede volver a ejecutar sin romper nada.
--
-- Deja listas las fotos de:
--   * Alertas ciudadanas        (reportes + bucket reportes)
--   * Centro de ayuda           (solicitudes_ayuda + bucket evidencias/soporte)
--   * Registros / tipificación  (registros_campo + bucket evidencias)
--   * Incidencias de conductores(incidencias + bucket incidencias)
--   * Novedades                 (novedades + bucket novedades)
--   * Avisos masivos            (notificaciones + bucket avisos)
--   * Campañas / beneficios     (campanas_* + bucket campanas)

begin;

/* ---------------------------------------------------------------------------
 * 1. Columnas de foto que faltaban en instalaciones sin la migración Módulo 5
 * ------------------------------------------------------------------------- */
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

  if to_regclass('public.notificaciones') is not null then
    execute 'alter table public.notificaciones add column if not exists imagen_url text';
    execute 'alter table public.notificaciones add column if not exists banner boolean not null default false';
    execute 'alter table public.notificaciones add column if not exists banner_ubicacion text';
  end if;

  if to_regclass('public.novedades') is not null then
    execute 'alter table public.novedades add column if not exists imagen_url text';
  end if;

  if to_regclass('public.campanas_beneficios') is not null then
    execute 'alter table public.campanas_beneficios add column if not exists imagen_url text';
  end if;

  if to_regclass('public.campanas_popup') is not null then
    execute 'alter table public.campanas_popup add column if not exists imagen_url text';
  end if;
end $$;

/* ---------------------------------------------------------------------------
 * 2. Incidencias de conductores (la app ya las usa)
 * ------------------------------------------------------------------------- */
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

/* ---------------------------------------------------------------------------
 * 3. Buckets públicos de imágenes
 * ------------------------------------------------------------------------- */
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

/* ---------------------------------------------------------------------------
 * 4. Lectura pública de las fotos
 * ------------------------------------------------------------------------- */
drop policy if exists ecopillco_photos_read on storage.objects;
create policy ecopillco_photos_read on storage.objects for select
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

/* ---------------------------------------------------------------------------
 * 5. Subida / actualización / borrado por el dueño autenticado
 * ------------------------------------------------------------------------- */
drop policy if exists ecopillco_photos_insert on storage.objects;
create policy ecopillco_photos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and owner = auth.uid()
  );

drop policy if exists ecopillco_photos_update on storage.objects;
create policy ecopillco_photos_update on storage.objects for update to authenticated
  using (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_admin())
  )
  with check (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_admin())
  );

drop policy if exists ecopillco_photos_delete on storage.objects;
create policy ecopillco_photos_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_admin())
  );

/* ---------------------------------------------------------------------------
 * 6. Fotos del Centro de ayuda: permite la carpeta soporte/ incluso sin sesión
 * ------------------------------------------------------------------------- */
drop policy if exists ecopillco_support_photo_insert on storage.objects;
create policy ecopillco_support_photo_insert on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'evidencias'
    and (storage.foldername(name))[1] = 'soporte'
  );

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

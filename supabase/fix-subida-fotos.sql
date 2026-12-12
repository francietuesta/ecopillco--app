-- Fix rápido de subida de fotos · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Idempotente. Crea los buckets y deja la subida permitida para usuarios
-- autenticados (sin exigir que la carpeta sea el auth.uid()).

begin;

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

-- Elimina las políticas de subida anteriores que puedan estar bloqueando.
drop policy if exists ecopillco_photos_insert on storage.objects;
drop policy if exists ecopillco_evidence_insert on storage.objects;
drop policy if exists ecopillco_campaign_banner_insert on storage.objects;
drop policy if exists ecopillco_notice_image_insert on storage.objects;
drop policy if exists ecopillco_news_image_insert on storage.objects;
drop policy if exists ecopillco_dashboard_images_insert on storage.objects;
drop policy if exists ecopillco_storage_insert_own on storage.objects;
drop policy if exists ecopillco_support_photo_insert on storage.objects;

create policy ecopillco_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_update on storage.objects;
create policy ecopillco_photos_update on storage.objects for update to authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'))
  with check (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

drop policy if exists ecopillco_photos_delete on storage.objects;
create policy ecopillco_photos_delete on storage.objects for delete to authenticated
  using (bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias'));

-- Centro de ayuda: permite la carpeta soporte/ incluso sin sesión.
create policy ecopillco_support_photo_insert on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'evidencias'
    and (storage.foldername(name))[1] = 'soporte'
  );

notify pgrst, 'reload schema';
commit;

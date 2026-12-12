-- Arreglo rápido TEMPORAL de subida de fotos · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Permite subir a los buckets de fotos tanto con sesión como sin sesión.
-- Sirve para confirmar que el problema es de permisos. Cuando las fotos
-- funcionen, se puede volver a la política solo para usuarios autenticados.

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

-- Subida abierta (temporal) para descartar el problema de rol/sesión.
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

notify pgrst, 'reload schema';
commit;

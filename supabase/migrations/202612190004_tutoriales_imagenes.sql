-- Imágenes para los tutoriales del panel administrativo.
-- Aplicar después de 202612190003_tutoriales.sql. Idempotente.
--
-- Agrega la columna imagen_url a public.tutoriales y crea el bucket público
-- `tutoriales` para que los administradores suban una portada por tutorial.
-- Cada archivo se guarda bajo la carpeta del auth.uid() del administrador.

begin;

alter table public.tutoriales
  add column if not exists imagen_url text;

insert into storage.buckets (id, name, public)
values ('tutoriales', 'tutoriales', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
where id = 'tutoriales';

drop policy if exists ecopillco_tutoriales_image_read on storage.objects;
create policy ecopillco_tutoriales_image_read on storage.objects
  for select using (bucket_id = 'tutoriales');

drop policy if exists ecopillco_tutoriales_image_insert on storage.objects;
create policy ecopillco_tutoriales_image_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tutoriales'
    and public.ecopillco_has_permission('tutoriales')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_tutoriales_image_update on storage.objects;
create policy ecopillco_tutoriales_image_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'tutoriales'
    and public.ecopillco_has_permission('tutoriales')
    and owner = auth.uid()
  )
  with check (
    bucket_id = 'tutoriales'
    and public.ecopillco_has_permission('tutoriales')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_tutoriales_image_delete on storage.objects;
create policy ecopillco_tutoriales_image_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tutoriales'
    and public.ecopillco_has_permission('tutoriales')
    and owner = auth.uid()
  );

comment on column public.tutoriales.imagen_url is
  'URL pública de la imagen del tutorial subida desde el panel administrativo.';

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

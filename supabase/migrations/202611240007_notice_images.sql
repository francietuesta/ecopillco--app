-- Módulo 7 · Avisos masivos con imagen.
-- Apply after 202611240006_notice_banners.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `imagen_url` guarda la URL pública de la imagen que el administrador adjunta
-- al aviso. Las imágenes viven en el bucket público `avisos`; solo los
-- administradores pueden escribir y cada archivo queda bajo su auth user id.

begin;

alter table public.notificaciones
  add column if not exists imagen_url text;

comment on column public.notificaciones.imagen_url is
  'URL pública de la imagen adjunta al aviso masivo (bucket avisos).';

-- Public bucket for notice images. Only administrators may write, and each
-- file must live under their auth user id.
insert into storage.buckets (id, name, public)
values ('avisos', 'avisos', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'avisos';

drop policy if exists ecopillco_notice_image_read on storage.objects;
create policy ecopillco_notice_image_read on storage.objects for select
  using (bucket_id = 'avisos');

drop policy if exists ecopillco_notice_image_insert on storage.objects;
create policy ecopillco_notice_image_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avisos'
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_notice_image_update on storage.objects;
create policy ecopillco_notice_image_update on storage.objects for update to authenticated
  using (bucket_id = 'avisos' and public.ecopillco_is_admin() and owner = auth.uid())
  with check (
    bucket_id = 'avisos'
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_notice_image_delete on storage.objects;
create policy ecopillco_notice_image_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avisos' and public.ecopillco_is_admin() and owner = auth.uid());

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

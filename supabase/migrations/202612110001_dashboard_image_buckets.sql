-- Imágenes subidas desde el panel administrativo.
-- Apply after 202611240007_notice_images.sql, 202611300001_module4_campaigns.sql
-- and 202612070004_news_posts.sql. Idempotente.
--
-- Repara los buckets públicos que usan los avisos, las campañas/pop-ups, las
-- campañas de beneficios y las novedades. Solo los administradores escriben y
-- cada archivo queda bajo su auth.uid(), mientras todos pueden leerlo desde la
-- app del ciudadano.
--
-- Si una subida falla, el editor guarda el aviso sin imagen en lugar de guardar
-- una ruta file:// que otros dispositivos no pueden abrir. Después de aplicar
-- esta migración, vuelve a subir la imagen.

begin;

alter table public.notificaciones add column if not exists imagen_url text;

insert into storage.buckets (id, name, public)
values
  ('avisos', 'avisos', true),
  ('campanas', 'campanas', true),
  ('novedades', 'novedades', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
where id in ('avisos', 'campanas', 'novedades');

drop policy if exists ecopillco_dashboard_images_read on storage.objects;
create policy ecopillco_dashboard_images_read on storage.objects for select
  using (bucket_id in ('avisos', 'campanas', 'novedades'));

drop policy if exists ecopillco_dashboard_images_insert on storage.objects;
create policy ecopillco_dashboard_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avisos', 'campanas', 'novedades')
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_dashboard_images_update on storage.objects;
create policy ecopillco_dashboard_images_update on storage.objects for update to authenticated
  using (
    bucket_id in ('avisos', 'campanas', 'novedades')
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('avisos', 'campanas', 'novedades')
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_dashboard_images_delete on storage.objects;
create policy ecopillco_dashboard_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('avisos', 'campanas', 'novedades')
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

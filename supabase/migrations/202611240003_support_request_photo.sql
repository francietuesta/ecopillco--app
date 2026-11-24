-- Módulo 7 · Foto adjunta en el Centro de ayuda.
-- Apply after 202611200012_support_requests.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- El vecino y el conductor pueden tomar una foto desde la app o elegir una de
-- su galería al escribir una solicitud de ayuda. La imagen se sube al bucket
-- público `evidencias` (carpeta `soporte/`) y su URL se guarda en `imagen_url`.

begin;

alter table public.solicitudes_ayuda
  add column if not exists imagen_url text;

comment on column public.solicitudes_ayuda.imagen_url is
  'URL pública de la foto adjunta a la solicitud (bucket evidencias, carpeta soporte/).';

-- Subidas de fotos de soporte: la carpeta "soporte" acepta a cualquier usuario,
-- con o sin sesión, porque las solicitudes de ayuda también son anónimas.
drop policy if exists ecopillco_support_photo_insert on storage.objects;
create policy ecopillco_support_photo_insert on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'evidencias'
    and (storage.foldername(name))[1] = 'soporte'
  );

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

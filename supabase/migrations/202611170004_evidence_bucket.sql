-- Módulo 2 · Evidencia fotográfica.
-- Apply after 202611170003_field_records.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- Public bucket: the app only stores random object paths under the driver's
-- user id and displays them through getPublicUrl(). Uploads and deletions stay
-- restricted to the authenticated owner.

begin;

insert into storage.buckets (id, name, public)
values ('evidencias', 'evidencias', true)
on conflict (id) do update set public = true;

-- A 5 MB limit keeps mobile uploads predictable. Images only.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'evidencias';

drop policy if exists ecopillco_evidence_read on storage.objects;
create policy ecopillco_evidence_read on storage.objects for select
  using (bucket_id = 'evidencias');

drop policy if exists ecopillco_evidence_insert on storage.objects;
create policy ecopillco_evidence_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidencias'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_evidence_update on storage.objects;
create policy ecopillco_evidence_update on storage.objects for update to authenticated
  using (bucket_id = 'evidencias' and owner = auth.uid())
  with check (bucket_id = 'evidencias' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists ecopillco_evidence_delete on storage.objects;
create policy ecopillco_evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidencias' and owner = auth.uid());

commit;

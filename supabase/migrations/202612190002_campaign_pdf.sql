-- Módulo 4 — PDF adjunto en los pop-ups.
-- Apply after 202612110001_dashboard_image_buckets.sql (o al menos después de
-- 202611300001_module4_campaigns.sql) en el SQL Editor de Supabase.
-- Es idempotente: se puede ejecutar varias veces.

begin;

alter table public.campanas_popup
  add column if not exists pdf_url text,
  add column if not exists pdf_nombre text not null default '';

-- El bucket `campanas` guarda tanto los banners como los PDF de los pop-ups.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campanas', 'campanas', true, 20971520,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
    'application/pdf'
  ]
)
on conflict (id) do update
  set public = true,
      file_size_limit = 20971520,
      allowed_mime_types = array[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
        'application/pdf'
      ];

notify pgrst, 'reload schema';

commit;

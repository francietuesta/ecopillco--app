-- Módulo 4 · Publicidad y Comunicación (Campañas y Pop-ups).
-- Apply after 202611170002_module_one_access.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `campanas_popup` stores the emergency campaigns created in the admin panel.
-- Citizens only receive them while `activa = true` and today is within
-- [fecha_inicio, fecha_fin]. Banners are stored in the public `campanas` bucket;
-- the app falls back to a local copy if either object is not deployed yet.

begin;

create table if not exists public.campanas_popup (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  contenido text not null,
  tipo text not null default 'institucional'
    check (tipo in ('institucional', 'educativo', 'comercial')),
  imagen_url text,
  frecuencia text not null default 'diaria'
    check (frecuencia in ('diaria', 'sesion')),
  fecha_inicio date not null default current_date,
  fecha_fin date not null,
  boton_texto text not null default '',
  boton_enlace text not null default '',
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Validate the campaign even if it is inserted directly with SQL.
alter table public.campanas_popup drop constraint if exists campanas_popup_titulo_len;
alter table public.campanas_popup add constraint campanas_popup_titulo_len
  check (char_length(btrim(titulo)) between 3 and 160);

alter table public.campanas_popup drop constraint if exists campanas_popup_contenido_len;
alter table public.campanas_popup add constraint campanas_popup_contenido_len
  check (char_length(btrim(contenido)) between 5 and 1200);

alter table public.campanas_popup drop constraint if exists campanas_popup_tipo_valido;
alter table public.campanas_popup add constraint campanas_popup_tipo_valido
  check (tipo in ('institucional', 'educativo', 'comercial'));

alter table public.campanas_popup drop constraint if exists campanas_popup_frecuencia_valida;
alter table public.campanas_popup add constraint campanas_popup_frecuencia_valida
  check (frecuencia in ('diaria', 'sesion'));

alter table public.campanas_popup drop constraint if exists campanas_popup_fechas_validas;
alter table public.campanas_popup add constraint campanas_popup_fechas_validas
  check (fecha_fin >= fecha_inicio);

alter table public.campanas_popup drop constraint if exists campanas_popup_boton_len;
alter table public.campanas_popup add constraint campanas_popup_boton_len
  check (char_length(boton_texto) <= 60 and char_length(boton_enlace) <= 500);

create index if not exists campanas_popup_vigencia_idx
  on public.campanas_popup (activa, fecha_inicio, fecha_fin);
create index if not exists campanas_popup_tipo_idx
  on public.campanas_popup (tipo);

-- Keep updated_at accurate for every edit made from the admin panel.
create or replace function public.ecopillco_touch_campana()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_campana() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_campana on public.campanas_popup;
create trigger ecopillco_touch_campana
  before update on public.campanas_popup
  for each row execute function public.ecopillco_touch_campana();

-- Row level security: citizens can read campaigns so their app can evaluate
-- dates and frequency locally; only administrators can create or edit them.
alter table public.campanas_popup enable row level security;

revoke all on public.campanas_popup from anon, authenticated;
grant select on public.campanas_popup to anon, authenticated;
grant insert, update, delete on public.campanas_popup to authenticated;

drop policy if exists ecopillco_read_campaigns on public.campanas_popup;
create policy ecopillco_read_campaigns on public.campanas_popup
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_campaigns on public.campanas_popup;
create policy ecopillco_manage_campaigns on public.campanas_popup
  for all to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

-- Public bucket for promotional banners. Only administrators may write, and
-- each file must live under their auth user id.
insert into storage.buckets (id, name, public)
values ('campanas', 'campanas', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'campanas';

drop policy if exists ecopillco_campaign_banner_read on storage.objects;
create policy ecopillco_campaign_banner_read on storage.objects for select
  using (bucket_id = 'campanas');

drop policy if exists ecopillco_campaign_banner_insert on storage.objects;
create policy ecopillco_campaign_banner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campanas'
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_campaign_banner_update on storage.objects;
create policy ecopillco_campaign_banner_update on storage.objects for update to authenticated
  using (bucket_id = 'campanas' and public.ecopillco_is_admin() and owner = auth.uid())
  with check (
    bucket_id = 'campanas'
    and public.ecopillco_is_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_campaign_banner_delete on storage.objects;
create policy ecopillco_campaign_banner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'campanas' and public.ecopillco_is_admin() and owner = auth.uid());

-- Campaigns of demonstration aligned with the app seeds. The admin panel can
-- replace them at any time; `on conflict` keeps re-runs safe.
insert into public.campanas_popup
  (id, titulo, contenido, tipo, frecuencia, fecha_inicio, fecha_fin,
   boton_texto, boton_enlace, activa)
values
  ('44444444-4444-4444-8444-444444444401',
   'Bienvenido a EcoPillco',
   'Tu municipalidad ahora te acompaña con horarios, reportes y campañas ambientales en un solo lugar. Revisa el cronograma de tu zona y suma tu granito de arena.',
   'institucional', 'diaria', current_date - 7, current_date + 30,
   'Ver cronograma', '/schedule', true),
  ('44444444-4444-4444-8444-444444444402',
   'Taller de compostaje vecinal',
   'Aprende a transformar tus residuos orgánicos en abono para tu huerto. Inscripciones abiertas en la oficina de medio ambiente de Pillcomarca.',
   'educativo', 'sesion', current_date + 5, current_date + 25,
   '', '', true),
  ('44444444-4444-4444-8444-444444444403',
   'Feria verde de mayo',
   'Gracias por participar en la feria ambiental distrital. Muy pronto compartiremos las fotos y los resultados de la jornada.',
   'comercial', 'diaria', current_date - 30, current_date - 2,
   '', '', true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;

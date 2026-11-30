-- Módulo 4 — Campañas y pop-ups.
-- Crea la tabla completa que la app ya usa y el bucket de banners.
-- Es idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.campanas_popup (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  contenido text not null,
  tipo text not null default 'institucional'
    check (tipo in ('institucional', 'educativo', 'comercial')),
  audiencia text not null default 'todos'
    check (audiencia in ('todos', 'ciudadano', 'conductor')),
  imagen_url text,
  frecuencia text not null default 'apertura'
    check (frecuencia in ('apertura', 'diaria', 'intervalo', 'semanal', 'unica')),
  intervalo_minutos integer not null default 60
    check (intervalo_minutos between 1 and 10080),
  fecha_inicio date not null default current_date,
  fecha_fin date not null,
  boton_texto text not null default '',
  boton_enlace text not null default '',
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campanas_popup_titulo_len
    check (char_length(btrim(titulo)) between 3 and 160),
  constraint campanas_popup_contenido_len
    check (char_length(btrim(contenido)) between 5 and 1200),
  constraint campanas_popup_fechas_validas
    check (fecha_fin >= fecha_inicio),
  constraint campanas_popup_boton_len
    check (char_length(boton_texto) <= 60 and char_length(boton_enlace) <= 500)
);

-- Compatibilidad con instalaciones que tengan una versión anterior.
alter table public.campanas_popup
  add column if not exists audiencia text not null default 'todos',
  add column if not exists intervalo_minutos integer not null default 60;

alter table public.campanas_popup drop constraint if exists campanas_popup_frecuencia_check;
alter table public.campanas_popup drop constraint if exists campanas_popup_frecuencia_valida;
alter table public.campanas_popup add constraint campanas_popup_frecuencia_valida
  check (frecuencia in ('apertura', 'diaria', 'intervalo', 'semanal', 'unica'));

alter table public.campanas_popup drop constraint if exists campanas_popup_audiencia_check;
alter table public.campanas_popup drop constraint if exists campanas_popup_audiencia_valida;
alter table public.campanas_popup add constraint campanas_popup_audiencia_valida
  check (audiencia in ('todos', 'ciudadano', 'conductor'));

alter table public.campanas_popup drop constraint if exists campanas_popup_intervalo_rango;
alter table public.campanas_popup add constraint campanas_popup_intervalo_rango
  check (intervalo_minutos between 1 and 10080);

create index if not exists campanas_popup_vigencia_idx
  on public.campanas_popup (activa, fecha_inicio, fecha_fin);
create index if not exists campanas_popup_audiencia_idx
  on public.campanas_popup (audiencia, activa);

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
  using (public.ecopillco_has_permission('campanas'))
  with check (public.ecopillco_has_permission('campanas'));

-- Bucket para los banners.
insert into storage.buckets (id, name, public)
values ('campanas', 'campanas', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'campanas';

drop policy if exists ecopillco_campaign_banner_read on storage.objects;
create policy ecopillco_campaign_banner_read on storage.objects
  for select using (bucket_id = 'campanas');

drop policy if exists ecopillco_campaign_banner_insert on storage.objects;
create policy ecopillco_campaign_banner_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'campanas'
    and public.ecopillco_has_permission('campanas')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_campaign_banner_update on storage.objects;
create policy ecopillco_campaign_banner_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'campanas'
    and public.ecopillco_has_permission('campanas')
    and owner = auth.uid()
  )
  with check (
    bucket_id = 'campanas'
    and public.ecopillco_has_permission('campanas')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_campaign_banner_delete on storage.objects;
create policy ecopillco_campaign_banner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'campanas'
    and public.ecopillco_has_permission('campanas')
    and owner = auth.uid()
  );

-- Campañas iniciales de demostración.
insert into public.campanas_popup
  (id, titulo, contenido, tipo, audiencia, frecuencia, fecha_inicio, fecha_fin,
   boton_texto, boton_enlace, activa)
values
  ('44444444-4444-4444-8444-444444444401',
   'Bienvenido a EcoPillco',
   'Tu municipalidad ahora te acompaña con horarios, reportes y campañas ambientales en un solo lugar.',
   'institucional', 'todos', 'apertura', current_date - 7, current_date + 30,
   'Ver cronograma', '/schedule', true),
  ('44444444-4444-4444-8444-444444444402',
   'Taller de compostaje vecinal',
   'Aprende a transformar tus residuos orgánicos en abono para tu huerto. Inscripciones abiertas en la oficina de medio ambiente.',
   'educativo', 'todos', 'apertura', current_date + 5, current_date + 25,
   '', '', true),
  ('44444444-4444-4444-8444-444444444403',
   'Feria verde del distrito',
   'Gracias por participar en la feria ambiental. Muy pronto compartiremos fotos y resultados de la jornada.',
   'comercial', 'todos', 'diaria', current_date - 30, current_date - 2,
   '', '', true)
on conflict (id) do nothing;

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

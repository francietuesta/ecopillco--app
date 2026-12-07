-- Novedades del distrito.
-- The administrator publishes news in the dashboard (`/admin-dashboard` →
-- «Novedades») and citizens read them in the app (`/news`).
-- Es idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.novedades (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text not null,
  categoria text not null default 'Noticias'
    check (categoria in ('Noticias', 'Campañas', 'Avisos')),
  imagen_url text,
  fecha_publicacion date not null default current_date,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint novedades_titulo_len
    check (char_length(btrim(titulo)) between 3 and 160),
  constraint novedades_descripcion_len
    check (char_length(btrim(descripcion)) between 10 and 2000)
);

create index if not exists novedades_publicacion_idx
  on public.novedades (activa, fecha_publicacion desc);
create index if not exists novedades_categoria_idx
  on public.novedades (categoria, activa, fecha_publicacion desc);

create or replace function public.ecopillco_touch_novedad()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_novedad() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_novedad on public.novedades;
create trigger ecopillco_touch_novedad
  before update on public.novedades
  for each row execute function public.ecopillco_touch_novedad();

-- Nuevo permiso del panel. Los administradores lo reciben automáticamente
-- porque `ecopillco_has_permission` siempre devuelve true para ellos.
create or replace function public.ecopillco_all_permissions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'monitoreo', 'programacion', 'reportes', 'usuarios', 'campanas',
    'novedades', 'segregacion', 'equipo', 'exportaciones', 'avisos', 'puntos'
  ]::text[];
$$;
revoke all on function public.ecopillco_all_permissions() from public, anon, authenticated;

alter table public.novedades enable row level security;
revoke all on public.novedades from anon, authenticated;
grant select on public.novedades to anon, authenticated;
grant insert, update, delete on public.novedades to authenticated;

drop policy if exists ecopillco_read_news on public.novedades;
create policy ecopillco_read_news on public.novedades
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_news on public.novedades;
create policy ecopillco_manage_news on public.novedades
  for all to authenticated
  using (public.ecopillco_has_permission('novedades'))
  with check (public.ecopillco_has_permission('novedades'));

-- Bucket público para las imágenes de las novedades.
insert into storage.buckets (id, name, public)
values ('novedades', 'novedades', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'novedades';

drop policy if exists ecopillco_news_image_read on storage.objects;
create policy ecopillco_news_image_read on storage.objects
  for select using (bucket_id = 'novedades');

drop policy if exists ecopillco_news_image_insert on storage.objects;
create policy ecopillco_news_image_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'novedades'
    and public.ecopillco_has_permission('novedades')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_news_image_update on storage.objects;
create policy ecopillco_news_image_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'novedades'
    and public.ecopillco_has_permission('novedades')
    and owner = auth.uid()
  )
  with check (
    bucket_id = 'novedades'
    and public.ecopillco_has_permission('novedades')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_news_image_delete on storage.objects;
create policy ecopillco_news_image_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'novedades'
    and public.ecopillco_has_permission('novedades')
    and owner = auth.uid()
  );

-- Novedades iniciales de demostración. Tienen los mismos ids que la copia
-- local de la app para que no se dupliquen.
insert into public.novedades
  (id, titulo, descripcion, categoria, fecha_publicacion, activa)
values
  ('55555555-5555-4555-8555-555555555501',
   'Nueva planta de valorización de residuos orgánicos',
   'El municipio inaugura una planta procesadora de compost para transformar residuos domiciliarios en abono para los parques.',
   'Noticias', current_date - 3, true),
  ('55555555-5555-4555-8555-555555555502',
   '¡Juntos mantenemos Pillcomarca limpio y verde!',
   'Participa en la jornada vecinal de recolección de botellas plásticas y cartón. Una pequeña acción hace una gran diferencia.',
   'Campañas', current_date - 6, true),
  ('55555555-5555-4555-8555-555555555503',
   'Horario especial por feriado patronal',
   'El servicio de recolección nocturna se adelantará a las 18:00 horas durante los días festivos.',
   'Avisos', current_date - 8, true),
  ('55555555-5555-4555-8555-555555555504',
   'Aprende a separar tus residuos en casa',
   'Talleres gratuitos para juntas vecinales sobre residuos orgánicos, reciclables y no aprovechables.',
   'Noticias', current_date - 13, true)
on conflict (id) do nothing;

comment on table public.novedades is
  'Novedades publicadas por el municipio y visibles en la app del ciudadano.';
comment on column public.novedades.fecha_publicacion is
  'Día desde el que la novedad aparece en la app; una fecha futura la deja programada.';

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

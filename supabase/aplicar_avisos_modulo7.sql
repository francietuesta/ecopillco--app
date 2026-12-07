-- EcoPillco · Módulo 7 — Avisos de recolección.
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- Crea/actualiza la tabla `notificaciones`, sus políticas y el bucket de imágenes.
-- Es idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  contenido text not null,
  tipo text not null default 'horario'
    check (tipo in ('horario', 'alerta', 'campaña', 'mantenimiento', 'otro')),
  para text not null default 'todos'
    check (para in ('todos', 'zona', 'personal', 'ciudadano', 'conductor')),
  sector text,
  leido boolean not null default false,
  fecha_enviado timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notificaciones
  add column if not exists banner boolean not null default false,
  add column if not exists banner_ubicacion text,
  add column if not exists imagen_url text,
  add column if not exists usuario_id uuid references auth.users (id) on delete cascade,
  add column if not exists push_enviado_en timestamptz;

/* ------------------------------ Validaciones ------------------------------ */

alter table public.notificaciones drop constraint if exists notificaciones_titulo_len;
alter table public.notificaciones add constraint notificaciones_titulo_len
  check (char_length(btrim(titulo)) between 5 and 200);

alter table public.notificaciones drop constraint if exists notificaciones_contenido_len;
alter table public.notificaciones add constraint notificaciones_contenido_len
  check (char_length(btrim(contenido)) between 10 and 2000);

alter table public.notificaciones drop constraint if exists notificaciones_para_check;
alter table public.notificaciones drop constraint if exists notificaciones_para_valida;
alter table public.notificaciones add constraint notificaciones_para_valida
  check (para in ('todos', 'zona', 'personal', 'ciudadano', 'conductor'));

alter table public.notificaciones drop constraint if exists notificaciones_banner_ubicacion_check;
alter table public.notificaciones drop constraint if exists notificaciones_banner_ubicacion_valida;
alter table public.notificaciones add constraint notificaciones_banner_ubicacion_valida
  check (
    banner_ubicacion is null
    or banner_ubicacion in ('inicio', 'cronograma', 'novedades', 'beneficios', 'servicios')
  );

alter table public.notificaciones drop constraint if exists notificaciones_banner_completo;
alter table public.notificaciones add constraint notificaciones_banner_completo
  check (banner = false or banner_ubicacion is not null);

/* --------------------------------- Índices -------------------------------- */

create index if not exists notificaciones_para_idx
  on public.notificaciones (para);
create index if not exists notificaciones_tipo_idx
  on public.notificaciones (tipo);
create index if not exists notificaciones_vigencia_idx
  on public.notificaciones (leido, fecha_enviado);
create index if not exists notificaciones_usuario_idx
  on public.notificaciones (created_at);
create index if not exists notificaciones_banner_idx
  on public.notificaciones (banner, banner_ubicacion, fecha_enviado desc)
  where banner;
create index if not exists notificaciones_usuario_destino_idx
  on public.notificaciones (usuario_id, created_at desc)
  where usuario_id is not null;
create index if not exists notificaciones_push_pendiente_idx
  on public.notificaciones (created_at)
  where push_enviado_en is null;

/* ------------------------------- RLS y accesos ---------------------------- */

alter table public.notificaciones enable row level security;
revoke all on public.notificaciones from anon, authenticated;
grant select on public.notificaciones to anon, authenticated;
grant insert, update, delete on public.notificaciones to authenticated;

-- Lectura: avisos públicos para todos; los dirigidos solo a su destinatario;
-- administradores y supervisores con permiso `avisos` ven todo.
drop policy if exists ecopillco_read_notifications on public.notificaciones;
create policy ecopillco_read_notifications on public.notificaciones
  for select to anon, authenticated
  using (
    usuario_id is null
    or (
      auth.uid() is not null
      and (
        usuario_id = auth.uid()
        or public.ecopillco_has_permission('avisos')
      )
    )
  );

-- Crear, editar y eliminar avisos: solo quien tenga el permiso `avisos`.
drop policy if exists ecopillco_manage_notifications on public.notificaciones;
create policy ecopillco_manage_notifications on public.notificaciones
  for all to authenticated
  using (public.ecopillco_has_permission('avisos'))
  with check (public.ecopillco_has_permission('avisos'));

-- Los usuarios pueden marcar un aviso como leído.
drop policy if exists ecopillco_mark_read_notifications on public.notificaciones;
create policy ecopillco_mark_read_notifications on public.notificaciones
  for update to authenticated
  using (true)
  with check (leido = true);

/* ------------------------ Bucket de imágenes de avisos -------------------- */

insert into storage.buckets (id, name, public)
values ('avisos', 'avisos', true)
on conflict (id) do update set public = true;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'avisos';

drop policy if exists ecopillco_notice_image_read on storage.objects;
create policy ecopillco_notice_image_read on storage.objects
  for select using (bucket_id = 'avisos');

drop policy if exists ecopillco_notice_image_insert on storage.objects;
create policy ecopillco_notice_image_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avisos'
    and public.ecopillco_has_permission('avisos')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_notice_image_update on storage.objects;
create policy ecopillco_notice_image_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avisos'
    and public.ecopillco_has_permission('avisos')
    and owner = auth.uid()
  )
  with check (
    bucket_id = 'avisos'
    and public.ecopillco_has_permission('avisos')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists ecopillco_notice_image_delete on storage.objects;
create policy ecopillco_notice_image_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avisos'
    and public.ecopillco_has_permission('avisos')
    and owner = auth.uid()
  );

/* --------------------------- Avisos de bienvenida ------------------------- */

insert into public.notificaciones
  (id, titulo, contenido, tipo, para, leido, fecha_enviado, created_at, banner)
values
  ('77777777-7777-4777-8777-777777777701',
   'Cambio de horario por feriado',
   'El servicio de recolección selectiva del viernes se adelantará a las 14:00. No dejes tus residuos en la vía después de las 14:30.',
   'horario', 'todos', false, now() - interval '2 days', now() - interval '2 days', false),
  ('77777777-7777-4777-8777-777777777702',
   'Vía bloqueada por caída de árbol',
   'El sector 3 de Pillcomarca presenta una caída de árbol sobre la vía principal. Evita la zona y reporta cualquier acumulación de residuos.',
   'alerta', 'todos', false, now() - interval '1 day', now() - interval '1 day', false),
  ('77777777-7777-4777-8777-777777777703',
   'Campaña «Plástico Cero»',
   'Únete a la campaña semanal de reducción de plásticos de un solo uso. Lleva tus envases reutilizables al centro de acopio más cercano.',
   'campaña', 'todos', true, now() - interval '3 days', now() - interval '3 days', false),
  ('77777777-7777-4777-8777-777777777704',
   'Mantenimiento de contenedores',
   'Los contenedores de segregación del Sector 2 serán vaciados el sábado por la mañana. El servicio se reanuda con normalidad el lunes.',
   'mantenimiento', 'zona', false, now() - interval '4 days', now() - interval '4 days', false)
on conflict (id) do nothing;

comment on table public.notificaciones is
  'Avisos y alertas masivas del distrito de Pillcomarca: horarios, alertas ambientales, campañas y mensajes operativos.';

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

-- Módulo 7 · Soporte y Capacitación Ciudadana / Operativa
-- Apply after 202611190011_notifications-table.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `public.solicitudes_ayuda` guarda los mensajes que los vecinos escriben desde
-- el celular (Centro de ayuda → "¿Qué necesitas?"). El panel administrativo los
-- lee, los marca en revisión y los responde desde su propio Centro de ayuda.

begin;

create table if not exists public.solicitudes_ayuda (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references auth.users (id) on delete set null,
  nombre text not null,
  contacto text,
  categoria text not null default 'otro'
    check (categoria in ('recoleccion', 'horarios', 'reportes', 'app', 'reclamo', 'otro')),
  mensaje text not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_revision', 'atendida')),
  respuesta text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists solicitudes_ayuda_estado_idx
  on public.solicitudes_ayuda (estado);
create index if not exists solicitudes_ayuda_fecha_idx
  on public.solicitudes_ayuda (created_at desc);
create index if not exists solicitudes_ayuda_usuario_idx
  on public.solicitudes_ayuda (usuario_id, created_at desc);

alter table public.solicitudes_ayuda drop constraint if exists solicitudes_ayuda_nombre_len;
alter table public.solicitudes_ayuda add constraint solicitudes_ayuda_nombre_len
  check (char_length(btrim(nombre)) between 2 and 120);

alter table public.solicitudes_ayuda drop constraint if exists solicitudes_ayuda_mensaje_len;
alter table public.solicitudes_ayuda add constraint solicitudes_ayuda_mensaje_len
  check (char_length(btrim(mensaje)) between 10 and 2000);

alter table public.solicitudes_ayuda drop constraint if exists solicitudes_ayuda_contacto_len;
alter table public.solicitudes_ayuda add constraint solicitudes_ayuda_contacto_len
  check (contacto is null or char_length(contacto) <= 120);

alter table public.solicitudes_ayuda drop constraint if exists solicitudes_ayuda_respuesta_len;
alter table public.solicitudes_ayuda add constraint solicitudes_ayuda_respuesta_len
  check (char_length(respuesta) <= 1500);

-- Row Level Security
alter table public.solicitudes_ayuda enable row level security;

revoke all on public.solicitudes_ayuda from anon, authenticated;
grant select, insert on public.solicitudes_ayuda to anon, authenticated;
grant update on public.solicitudes_ayuda to authenticated;

-- 1. Cualquier vecino (con o sin sesión) puede escribir una solicitud nueva.
drop policy if exists ecopillco_support_insert on public.solicitudes_ayuda;
create policy ecopillco_support_insert on public.solicitudes_ayuda
  for insert to anon, authenticated
  with check (estado = 'pendiente' and respuesta = '');

-- 2. El vecino ve sus propias solicitudes; el administrador ve todas.
drop policy if exists ecopillco_support_select on public.solicitudes_ayuda;
create policy ecopillco_support_select on public.solicitudes_ayuda
  for select to authenticated
  using (public.ecopillco_is_admin() or usuario_id = auth.uid());

-- 3. Solo el equipo administrativo cambia estados y responde.
drop policy if exists ecopillco_support_update on public.solicitudes_ayuda;
create policy ecopillco_support_update on public.solicitudes_ayuda
  for update to authenticated
  using (public.ecopillco_is_admin())
  with check (public.ecopillco_is_admin());

comment on table public.solicitudes_ayuda is
  'Solicitudes de ayuda que los vecinos de Pillcomarca escriben desde la app móvil. El panel administrativo las revisa y responde.';

-- Solicitudes de demostración para que la bandeja del panel nunca esté vacía.
insert into public.solicitudes_ayuda (id, nombre, contacto, categoria, mensaje, estado, respuesta, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'Lucía Paredes', 'lucia.paredes@correo.com', 'horarios',
   'Buenas tardes, el camión pasa por mi calle antes de las 6 de la mañana y todavía tengo la basura adentro. ¿Pueden decirme el horario exacto para Cayhuayna?',
   'pendiente', '', now() - interval '3 hours', now() - interval '3 hours'),
  ('22222222-2222-4222-8222-222222222222', 'Rosa Huamán', '987 654 321', 'recoleccion',
   'En el jirón Los Álamos llevamos tres días sin recolección. Hay bolsas acumuladas en la esquina y ya empieza a oler mal.',
   'pendiente', '', now() - interval '6 hours', now() - interval '6 hours'),
  ('33333333-3333-4333-8333-333333333333', 'Carlos Mendoza', 'carlos.m@correo.com', 'app',
   'Cuando intento enviar un reporte con foto, la aplicación se cierra sola. Uso un celular Android. ¿Qué puedo hacer?',
   'en_revision', '', now() - interval '1 day', now() - interval '20 hours'),
  ('44444444-4444-4444-8444-444444444444', 'María Salazar', 'maria.salazar@correo.com', 'reportes',
   'Registré un punto crítico frente al mercado hace una semana y sigue apareciendo como pendiente. ¿Ya lo revisaron?',
   'atendida', 'El reporte fue validado por la cuadrilla del sector y el punto ya fue limpiado. Gracias por avisar.',
   now() - interval '2 days', now() - interval '2 days'),
  ('55555555-5555-4555-8555-555555555555', 'Jorge Ramos', '956 112 233', 'reclamo',
   'El camión dejó residuos regados en la Av. Túpac Amaru después de pasar. Solicito que la cuadrilla regrese a limpiar la zona.',
   'pendiente', '', now() - interval '3 days', now() - interval '3 days')
on conflict (id) do nothing;

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

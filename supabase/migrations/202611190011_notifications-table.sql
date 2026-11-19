-- Módulo 7 · Soporte y Capacitación Ciudadana / Operativa
-- Apply after 202611180010_module_four_campaign_popups.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- `public.notificaciones` almacena los avisos y alertas masivas generadas
-- desde el panel administrativo y sincronizadas a las vistas de ciudadanos y conductores.
--
-- Pilar 1: Canal de Notificaciones y Avisos Masivos
-- Pilar 2: Centro de Ayuda y Tutoriales (queda en el código React Native)

begin;

-- Tabla de notificaciones/avisos masivos
create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  contenido text not null,
  tipo text not null default 'horario'
    check (tipo in ('horario', 'alerta', 'campaña', 'mantenimiento', 'otro')),
  para text not null default 'todos'
    check (para in ('todos', 'zona', 'personal', 'ciudadano')),
  sector text,        -- opcional: sector o zona específica (ej: "Sector 1", "Urbanización Las Palmeras")
  leido boolean not null default false,
  fecha_enviado timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Índices para consultas frecuentes
create index if not exists notificaciones_para_idx
  on public.notificaciones (para);
create index if not exists notificaciones_tipo_idx
  on public.notificaciones (tipo);
create index if not exists notificaciones_vigencia_idx
  on public.notificaciones (leido, fecha_enviado);
create index if not exists notificaciones_usuario_idx
  on public.notificaciones (created_at);

-- Validar longitudes y consistencia de datos
alter table public.notificaciones drop constraint if exists notificaciones_titulo_len;
alter table public.notificaciones add constraint notificaciones_titulo_len
  check (char_length(btrim(titulo)) between 5 and 200);

alter table public.notificaciones drop constraint if exists notificaciones_contenido_len;
alter table public.notificaciones add constraint notificaciones_contenido_len
  check (char_length(btrim(contenido)) between 10 and 2000);

alter table public.notificaciones drop constraint if exists notificaciones_fecha_fin; -- no aplica, usamos fecha_enviado

-- Row Level Security: todos pueden leer; solo administradores pueden insertar/actualizar
alter table public.notificaciones enable row level security;

-- Políticas RLS
-- 1. Lectura pública (ciudadanos y conductores ven los avisos en sus pantallas)
revoke all on public.notificaciones from anon, authenticated;
grant select on public.notificaciones to anon, authenticated;

-- 2. Solo administradores pueden crear y gestionar avisos
revoke all on public.notificaciones from authenticated;
create policy ecopillco_manage_notifications on public.notificaciones
  for all to authenticated
using (public.ecopillco_is_admin())
with check (public.ecopillco_is_admin());

-- 3. Los usuarios pueden marcar sus propias notificaciones como leídas (update propio)
create policy ecopillco_mark_read_notifications on public.notificaciones
  for update to authenticated
using (true)
with check (leido = true);

-- Comentar en la tabla
comment on table public.notificaciones is
  'Avisos y alertas masivas del distrito de Pillcomarca. Almacena horarios de recolección, alertas ambientales, campañas y mensajes operativos.';

-- Insertar registros de demostración alineados con los seeds de la app.
-- Estos avisos aparecerán automáticamente en las vistas de ciudadanos y conductores.
insert into public.notificaciones (titulo, contenido, tipo, para, leido, fecha_enviado, created_at)
values
  -- Aviso de cambio de horario
  ('Cambio de horario por feriado', 'El servicio de recolección selectiva del viernes 20 de diciembre se adelantará a las 14:00 horas. No dejes tus residuos en la vía después de las 14:30.', 'horario', 'todos', false, current_date - 2, current_date),
  -- Alerta de vía bloqueada
  ('Vía bloqueada por caída de árbol', 'El sector 3 de Pillcomarca presenta una caída de árbol sobre la vía principal. Se recomienda evitar la zona y reportar cualquier acumulación de residuos.', 'alerta', 'todos', false, current_date - 1, current_date),
  -- Campaña ambiental
    ('Campaña "Plástico Cero"', 'Únete a nuestra campaña semanal de reducción de plásticos de un solo uso. Lleva tus envases reutilizables al centro de acopio más cercano.', 'campaña', 'todos', false, current_date - 3, current_date),
  -- Mantenimiento
    ('Mantenimiento de contenedores', 'Los contenedores de reciclaje del Sector 2 serán vaciados el sábado en la mañana. Servicio normal reanudado el lunes.', 'mantenimiento', 'zona', false, current_date - 4, current_date)
on conflict (id) do nothing;

-- Permisos definitivos sobre la tabla (asegurar order de RLS)
grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;
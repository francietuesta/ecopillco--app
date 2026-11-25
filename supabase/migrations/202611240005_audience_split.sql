-- Módulo 4 y 7 · Público objetivo: ciudadanos / conductores.
-- Apply after 202611240004_reports_help_merge.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- 1. `campanas_popup.audiencia` permite que un pop-up se muestre solo a
--    ciudadanos, solo a conductores o a ambos.
-- 2. `notificaciones.para` acepta el nuevo valor 'conductor' para separar los
--    avisos masivos entre ciudadanos y conductores. Se conserva 'personal'
--    como valor heredado de avisos anteriores.

begin;

alter table public.campanas_popup
  add column if not exists audiencia text not null default 'todos';

update public.campanas_popup
set audiencia = 'todos'
where audiencia is null or audiencia not in ('todos', 'ciudadano', 'conductor');

alter table public.campanas_popup drop constraint if exists campanas_popup_audiencia_check;
alter table public.campanas_popup drop constraint if exists campanas_popup_audiencia_valida;
alter table public.campanas_popup add constraint campanas_popup_audiencia_valida
  check (audiencia in ('todos', 'ciudadano', 'conductor'));

create index if not exists campanas_popup_audiencia_idx
  on public.campanas_popup (audiencia, activa);

comment on column public.campanas_popup.audiencia is
  'Público objetivo del pop-up: todos, ciudadano o conductor.';

alter table public.notificaciones drop constraint if exists notificaciones_para_check;
alter table public.notificaciones drop constraint if exists notificaciones_para_valida;
alter table public.notificaciones add constraint notificaciones_para_valida
  check (para in ('todos', 'zona', 'personal', 'ciudadano', 'conductor'));

comment on column public.notificaciones.para is
  'Destinatarios del aviso: todos, ciudadano, conductor o zona. "personal" es un valor heredado equivalente a conductor.';

grant usage on schema public to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- Módulo 2 · Registro Operativo: identidad del ciudadano atendido.
-- Apply after 202612020004_segregation_dni_padron.sql in the Supabase SQL Editor.
-- This file is idempotent: it can be re-run safely.
--
-- Cada pesaje del registro operativo queda asociado al ciudadano cuyo DNI se
-- validó en campo. Las columnas usan default '' para que las filas históricas
-- (capturadas antes de este cambio) sigan siendo válidas.

begin;

alter table public.registros_campo
  add column if not exists ciudadano_nombre text not null default '',
  add column if not exists ciudadano_dni text not null default '';

comment on column public.registros_campo.ciudadano_nombre is
  'Nombre del ciudadano cuyo DNI se validó en el registro operativo.';
comment on column public.registros_campo.ciudadano_dni is
  'DNI de 8 dígitos del ciudadano asociado al pesaje.';

create index if not exists registros_campo_ciudadano_dni_idx
  on public.registros_campo (ciudadano_dni, created_at desc);

notify pgrst, 'reload schema';
commit;

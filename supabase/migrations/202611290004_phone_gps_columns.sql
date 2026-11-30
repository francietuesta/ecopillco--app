-- Módulo 1 — GPS del celular del conductor.
-- Apply after 202611290003_supervisor_dispatch_points.sql.
-- Este archivo es idempotente.

begin;

alter table public.posiciones_flota
  add column if not exists precision_m double precision,
  add column if not exists velocidad_kmh double precision,
  add column if not exists rumbo double precision,
  add column if not exists reportado_en timestamptz;

alter table public.posiciones_flota drop constraint if exists posiciones_flota_precision_check;
alter table public.posiciones_flota add constraint posiciones_flota_precision_check
  check (precision_m is null or precision_m >= 0);

alter table public.posiciones_flota drop constraint if exists posiciones_flota_rumbo_check;
alter table public.posiciones_flota add constraint posiciones_flota_rumbo_check
  check (rumbo is null or (rumbo >= 0 and rumbo <= 360));

comment on column public.posiciones_flota.precision_m is
  'Radio de incertidumbre reportado por el GPS del celular, en metros.';
comment on column public.posiciones_flota.reportado_en is
  'Hora del fix del GPS. actualizado_en es la hora en que llegó al servidor.';

notify pgrst, 'reload schema';
commit;

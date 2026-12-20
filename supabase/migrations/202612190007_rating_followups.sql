-- Recordatorios de calificación: «¿Cómo fue la recolección?» 1 y 5 minutos
-- después de que el camión pasó por el domicilio.
-- Se puede ejecutar sola (aunque no se haya aplicado 006) y es idempotente.

begin;

alter table public.alertas_camion
  add column if not exists etapa text not null default '5min';

create index if not exists alertas_camion_etapa_idx
  on public.alertas_camion (usuario_id, ruta_id, etapa, enviada_en desc);

alter table public.alertas_camion
  drop constraint if exists alertas_camion_etapa_check;

alter table public.alertas_camion
  add constraint alertas_camion_etapa_check
  check (etapa in (
    '15min', '10min', '5min', 'llegada',
    'calificar_1min', 'calificar_5min'
  ));

comment on column public.alertas_camion.etapa is
  'Etapa del aviso: 15min, 10min, 5min, llegada, calificar_1min o calificar_5min.';

notify pgrst, 'reload schema';
commit;

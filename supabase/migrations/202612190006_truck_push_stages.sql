-- Notificaciones push del camión: 15, 10, 5 minutos y llegada.
-- Aplicar después de 202611260006_truck_push_alerts.sql en el SQL Editor.
-- Es idempotente: se puede volver a ejecutar sin riesgo.
--
-- `alertas_camion` ahora registra también la etapa avisada para poder enviar
-- las cuatro notificaciones de una misma vuelta sin duplicarlas.

begin;

alter table public.alertas_camion
  add column if not exists etapa text not null default '5min';

alter table public.alertas_camion
  drop constraint if exists alertas_camion_etapa_check;

alter table public.alertas_camion
  add constraint alertas_camion_etapa_check
  check (etapa in (
    '15min', '10min', '5min', 'llegada',
    'calificar_1min', 'calificar_5min'
  ));

create index if not exists alertas_camion_etapa_idx
  on public.alertas_camion (usuario_id, ruta_id, etapa, enviada_en desc);

comment on column public.alertas_camion.etapa is
  'Etapa del aviso enviado: 15min, 10min, 5min, llegada, calificar_1min o calificar_5min.';

notify pgrst, 'reload schema';
commit;

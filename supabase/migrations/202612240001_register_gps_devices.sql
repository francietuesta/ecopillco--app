-- Módulo 1 — Rastreadores GPS del vehículo (IMEI → placa).
-- Aplicar después de 202612190001_gps_devices.sql en el SQL Editor de Supabase.
-- Este archivo es idempotente: se puede volver a ejecutar sin duplicar filas.
--
-- La columna `ruta_id` queda nula hasta que se asigne cada vehículo a su ruta;
-- `vehiculo` guarda la placa del carro para que el receptor publique la posición
-- en `posiciones_flota` con `fuente = 'rastreador'`.

begin;

insert into public.dispositivos_gps (imei, vehiculo, activo)
values
  ('865190075106560', 'EAE-077', true),
  ('865190075156409', 'EAD-961', true),
  ('865190077765694', 'EAB-668', true),
  ('865190077764762', 'EAF-022', true),
  ('865190077766742', 'ARP-764', true)
on conflict (imei) do update
  set vehiculo = excluded.vehiculo,
      activo = true;

comment on column public.dispositivos_gps.ruta_id is
  'Ruta donde reporta el equipo (por ejemplo ruta-1). Null hasta asignarla.';

notify pgrst, 'reload schema';
commit;

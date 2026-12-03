-- Ubicación de las casas empadronadas para segregación en origen.
-- Aplicar después de 202611240002_segregation_qr.sql.
-- Este archivo es idempotente.
--
-- Agrega al padrón `codigos_segregacion`:
--   ruta_id    ruta de segregación que recoge en la casa (ruta-1 … ruta-6)
--   latitud    punto de la vivienda dibujado en el mapa
--   longitud
--
-- Con estas columnas el mapa de rutas marca cada casa del padrón dentro del
-- recorrido del camión de segregación, además de los puntos de acopio.

begin;

alter table public.codigos_segregacion
  add column if not exists ruta_id text,
  add column if not exists latitud double precision,
  add column if not exists longitud double precision;

alter table public.codigos_segregacion drop constraint if exists codigos_segregacion_ruta_formato;
alter table public.codigos_segregacion add constraint codigos_segregacion_ruta_formato
  check (ruta_id is null or ruta_id ~ '^ruta-[1-6]$');

alter table public.codigos_segregacion drop constraint if exists codigos_segregacion_ubicacion;
alter table public.codigos_segregacion add constraint codigos_segregacion_ubicacion
  check (
    (latitud is null and longitud is null)
    or (
      latitud is not null and longitud is not null
      and latitud between -90 and 90
      and longitud between -180 and 180
    )
  );

create index if not exists codigos_segregacion_ruta_idx
  on public.codigos_segregacion (ruta_id, activo);

-- Ubica los códigos de demostración sobre el trazado aproximado de su ruta.
-- Solo completa las casas que todavía no tienen punto para no pisar el trabajo
-- del administrador si la migración se vuelve a ejecutar.
update public.codigos_segregacion as c
set ruta_id = v.ruta_id,
    latitud = v.latitud,
    longitud = v.longitud,
    sector = v.sector
from (values
  ('ECO-SEG-0001', 'ruta-1', -9.95935, -76.24740, 'Calle San Andrés · Av. Juan Velasco Alvarado'),
  ('ECO-SEG-0002', 'ruta-1', -9.96330, -76.24610, 'Calle San Andrés · Av. Juan Velasco Alvarado'),
  ('ECO-SEG-0003', 'ruta-2', -9.96062, -76.24720, 'Jr. Guardia Civil · Av. Malecón Walker Soberón'),
  ('ECO-SEG-0004', 'ruta-2', -9.96004, -76.24375, 'Jr. Guardia Civil · Av. Malecón Walker Soberón'),
  ('ECO-SEG-0005', 'ruta-3', -9.96059, -76.24203, 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado'),
  ('ECO-SEG-0006', 'ruta-3', -9.96358, -76.24061, 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado'),
  ('ECO-SEG-0007', 'ruta-4', -9.95940, -76.24660, 'Calle Juan Velasco Alvarado · Av. Universitaria'),
  ('ECO-SEG-0008', 'ruta-4', -9.96330, -76.24489, 'Calle Juan Velasco Alvarado · Av. Universitaria'),
  ('ECO-SEG-0009', 'ruta-5', -9.96142, -76.24720, 'Av. Juan Velasco Alvarado · Calle Puente Piedra'),
  ('ECO-SEG-0010', 'ruta-5', -9.96084, -76.24375, 'Av. Juan Velasco Alvarado · Calle Puente Piedra'),
  ('ECO-SEG-0011', 'ruta-6', -9.95979, -76.24203, 'Jr. Villa Hermosa · Av. Campo Verde'),
  ('ECO-SEG-0012', 'ruta-6', -9.96278, -76.24061, 'Jr. Villa Hermosa · Av. Campo Verde')
) as v(codigo, ruta_id, latitud, longitud, sector)
where c.codigo = v.codigo
  and c.latitud is null;

comment on column public.codigos_segregacion.ruta_id is
  'Ruta de segregación que recoge en la casa; se deduce del punto si queda vacío.';
comment on column public.codigos_segregacion.latitud is
  'Punto de la vivienda empadronada dibujado en el mapa de la ruta.';
comment on column public.codigos_segregacion.longitud is
  'Punto de la vivienda empadronada dibujado en el mapa de la ruta.';

notify pgrst, 'reload schema';
commit;

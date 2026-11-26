-- Rutas reales de recolección selectiva (segregación) de Pillcomarca.
-- Apply after 202611250002_route_tracing.sql. Este archivo es idempotente.
--
-- Agrega el vehículo por asignación (`camion`), habilita el servicio
-- 'segregacion' y carga las seis rutas semanales con sus calles de referencia.
-- Los conductores quedan sin asignar; se completan desde el panel.

begin;

alter table public.asignaciones_rutas
  add column if not exists camion text not null default '';

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_servicio_check;
alter table public.asignaciones_rutas add constraint asignaciones_rutas_servicio_check
  check (servicio in ('general', 'reciclaje', 'segregacion'));

drop view if exists public.cronograma_distrital;
create view public.cronograma_distrital
with (security_invoker = true) as
select
  id, ruta_id, ruta_nombre, camion, zona, sector, servicio, dias, turno,
  hora_inicio, hora_fin, cuadrilla,
  case when btrim(conductor_nombre) = '' then null else conductor_nombre end as conductor_nombre,
  notas, activa, updated_at, ayudantes,
  recorrido, resumen_ruta, distancia_m
from public.asignaciones_rutas
where activa;

revoke all on public.cronograma_distrital from anon, authenticated;
grant select on public.cronograma_distrital to anon, authenticated;

insert into public.asignaciones_rutas
  (id, ruta_id, ruta_nombre, camion, zona, sector, servicio, dias, turno,
   hora_inicio, hora_fin, cuadrilla, conductor_nombre, ayudantes, notas, activa)
values
  ('33333333-3333-4333-8333-333333333301', 'ruta-verde', 'RUTA I', '', 'Pillcomarca centro',
   'Calle San Andrés · Av. Juan Velasco Alvarado', 'segregacion', array['lun'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Calle San Andrés (cruce con Av. Juan Velasco Alvarado), Pje. S/N (cruce con Calle San Andrés), Jr. Corazón de Jesús, Jr. Bolivia, Av. Juan Velasco Alvarado, Calle Marte, Calle Venus, Pje. 30 de Mayo, Calle Argentina, Pje. Panamá, Pje. Cuba, Jr. Venezuela, Jr. Perú, Jr. Uruguay, Jr. México, Palestina, Jr. S/N, Av. Ingeniería, Jr. Paraguay, Calle Augusto Figueroa, Adalberto Varrallanos, Príncipe Illatupa, Calle Ricardo Flores, Monseñor Sardinas, Ubr. Santa Cecilia, Monseñor Sardinas, Av. Universitaria, Jr. Javier Pulgar Vidal, Psj. María de los Ángeles, Jr. Ricardo Palma, Pje. Ricardo Palma, Psj. Los Sauces, Av. Juan Velasco Alvarado, Jr. Daniel Alcides Carrión, Av. Universitaria, Calle Las Azucenas, Calle Los Sauces, Jr. Bellavista, Jr. Los Ciruelos, Jr. Los Duraznos, Jr. San Fausto, Jr. Las Fresas, Jr. Los Naranjos, Jr. Los Ciruelos.',
   true),
  ('33333333-3333-4333-8333-333333333302', 'ruta-azul', 'RUTA II', '', 'Pillcomarca centro',
   'Jr. Guardia Civil · Av. Malecón Walker Soberón', 'segregacion', array['mar'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Jr. Guardia Civil, Av. Malecón Walker Soberón, Jr. Santa Rosa, Av. Universitaria, Av. Pillco Marca, Psj. Bethel, Jr. Los Alisos, Calle Andalucía, Pje. Los Claveles, Jr. Los Cerezos, Jr. Los Nísperos, Jr. Los Naranjos, Calle Andalucía, Jr. Los Mangos, Jr. Los Vilcos, Pje. Los Vilcos, Pje. Los Claveles, Jr. Los Cipreses, Pje. Los Nogales, Jr. Carlos Showin Ferrari, Av. Pillco Marca, Jr. Los Almendros, Jr. Los Jazmines, Jr. La Cantuta, Jr. Los Ficus, Pje. Sin Nombre, Av. Universitaria, Jr. Miraflores, Psj. Miraflores, Av. Pillco Marca; finaliza en Jr. Los Olivos (cruce con Av. Universitaria).',
   true),
  ('33333333-3333-4333-8333-333333333303', 'ruta-violeta', 'RUTA III', '', 'Pillcomarca centro',
   'Psj. Pillco Mozo · Av. Juan Velasco Alvarado', 'segregacion', array['mie'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Psj. Pillco Mozo, Av. Juan Velasco Alvarado, Jr. Las Fresas (intersección con Jr. Los Molles), Jr. Los Sauces hasta Av. Juan Velasco Alvarado, Jr. Los Naranjos, Jr. S/N, Jr. Las Palmeras hasta Jr. San Fausto, Jr. Los Olivos, Jr. Huallaga, Jr. San Martín de Porres, Jr. San Diego, Jr. Pillco Marca, Av. Juan, Jr. 28 de Julio, Av. Juan Velasco Alvarado, Jr. Bellavista, Jr. 28 de Julio, Psj. S/N, Jr. Unión, Av. Universitaria, Calle Las Brisas, Av. Universitaria, Jr. Victoria Guitarra hasta la Municipalidad, baja por Guitarra y entra al Psj. S/N, Calle Los Olivos, Jr. San Fausto, Calle 2 de Octubre, Av. Juan Velasco Alvarado; finaliza en Jr. Puente Piedra (cruce con Av. Universitaria).',
   true),
  ('33333333-3333-4333-8333-333333333304', 'ruta-verde', 'RUTA IV', '', 'Pillcomarca centro',
   'Calle Juan Velasco Alvarado · Av. Universitaria', 'segregacion', array['jue'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Calle Juan Velasco Alvarado (con Av. Universitaria), Av. Pillco Marca, Jr. Los Álamos, Pje. Juan Velasco Alvarado, Jr. Carlos Showin Ferrari, Jr. Los Álamos, Av. Universitaria, Jr. Los Pinos, Psj. Los Robles, Av. Pillco Marca, Psj. Los Pinos, Calle Los Sauces, Psj. Primavera, Psj. Las Palmas, Jr. Carlos Showin, Av. Universitaria, Calle Las Viñas, Psj. Los Jardines, Calle Carlos Showin, Calle Las Viñas, Av. Universitaria, Jr. Las Casuarinas, Jr. Las Palmas, Jr. Las Palmeras, Jr. Los Frutales; finaliza en Av. Pillco Marca (cruce con Av. Universitaria).',
   true),
  ('33333333-3333-4333-8333-333333333305', 'ruta-azul', 'RUTA V', '', 'Pillcomarca centro',
   'Av. Juan Velasco Alvarado · Calle Puente Piedra', 'segregacion', array['vie'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Av. Juan Velasco Alvarado (cruce con Calle Puente Piedra), Jr. Los Álamos, Av. Universitaria, Av. Juan Velasco Alvarado, Jr. Los Pinos, Av. Universitaria, Jr. Los Cedros, Jr. San Fausto, Jr. Los Pinos, Jr. López Albújar, Pje. S/N de López, Av. Brasil, Jr. Bellavista hasta la Municipalidad, Av. Ingeniería, Av. Andrés Fernández Garrido, Av. Juan Velasco Alvarado, Pje. Los Jazmines, Av. Andrés Fernández Garrido, Jr. Los Frutales, Av. Andrés Fernández Garrido, Jr. Las Gardenias, Jr. Los Frutales, Jr. 5 de Mayo, Calle 2 de Mayo, Psj. Horacio Zevallos, Jr. San Juan, Jr. Los Nogales, Jr. Primavera, Av. Juan Velasco Alvarado, Calle La Esperanza, Jr. Los Pajulles; finaliza en Av. Juan Velasco Alvarado hasta la Municipalidad.',
   true),
  ('33333333-3333-4333-8333-333333333306', 'ruta-violeta', 'RUTA VI', '', 'Pillcomarca centro',
   'Jr. Villa Hermosa · Av. Campo Verde', 'segregacion', array['sab'], 'manana',
   '06:30', '13:00', '', '', array[]::text[],
   'Recorrido: Jr. Villa Hermosa 106, Av. Campo Verde, Psj. Los Rosales, Jr. Los Jazmines, Jr. Orquídeas, Psj. S/N, Jr. Las Palmeras, Av. Las Palmeras, Psj. Los Quinuales, Jr. Las Begonias, Jr. Los Álamos, Av. Los Ángeles, Jr. Ucayali (cuadra 1), Jr. Marañón, Carretera Central km 7, Av. San Cristóbal, Pje. Rosavero, Rosavero, Av. Corazón de Jesús, Jr. San Cristóbal, Jr. Granados, Jr. Santa Rosa, Jr. Nuevo Paraíso, Jr. S/N, Psj. Cevallos, Jr. Cafetal, Jr. Girasoles, Jr. Primavera, Jr. Los Fresnos, Psj. Las Orquídeas, Av. Cervantes hasta Carretera Central Huánuco-Lima, Jr. Buenos Aires, Jr. Santa Rosa, Jr. S/N, Carretera Central Huánuco-Lima, Pje. Santa Rosa, Jr. S/N, Calle S/N frente al Cuartel, Jr. que sube a espalda de la I.E. El Gran Maestro, Carretera Central Huánuco-Lima, espalda de la Moliera; termina en la Carretera Central Huánuco-Lima.',
   true)
on conflict (id) do nothing;

-- Nombre de cuadrilla por defecto para que la matriz semanal no agrupe las seis
-- rutas en una sola fila; el panel puede renombrarlas.
update public.asignaciones_rutas
set cuadrilla = 'Cuadrilla ' || ruta_nombre
where id::text like '33333333-%' and btrim(cuadrilla) = '';

-- Las siete programaciones de demostración quedan inactivas para no mezclarse
-- con las rutas reales; el panel puede reactivarlas si se necesitan.
update public.asignaciones_rutas set activa = false
where id::text like '11111111-%';

notify pgrst, 'reload schema';
commit;

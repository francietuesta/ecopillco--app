-- Solo existen dos tipos de servicio: recolección general y segregación.
-- Elimina el tipo "reciclaje" del módulo de rutas y normaliza los datos previos.
-- Apply after 202611260001_real_segregation_routes.sql. Es idempotente.

begin;

alter table public.asignaciones_rutas drop constraint if exists asignaciones_rutas_servicio_check;

update public.asignaciones_rutas set servicio = 'segregacion' where servicio = 'reciclaje';

alter table public.asignaciones_rutas add constraint asignaciones_rutas_servicio_check
  check (servicio in ('general', 'segregacion'));

update public.asignaciones_rutas
set cuadrilla = replace(cuadrilla, 'reciclaje', 'segregación')
where cuadrilla ilike '%reciclaje%';

update public.asignaciones_rutas
set notas = replace(notas, 'reciclaje', 'segregación')
where notas ilike '%reciclaje%';

-- Los avisos ya publicados también dejan de mencionar "reciclaje".
do $$
begin
  if to_regclass('public.notificaciones') is not null then
    update public.notificaciones
    set contenido = replace(contenido, 'reciclaje', 'segregación')
    where contenido ilike '%reciclaje%';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

-- Limpieza de reportes de prueba · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → pegar → Run.
-- ¡IRREVERSIBLE! Revisa primero los conteos; si solo quieres limpiar el Centro
-- de ayuda, ejecuta únicamente el bloque de `solicitudes_ayuda`.

-- 0) Vista previa: cuántos registros hay ahora
select 'solicitudes_ayuda' as tabla, count(*) as filas from public.solicitudes_ayuda
union all
select 'reportes', count(*) from public.reportes
union all
select 'registros_campo', count(*) from public.registros_campo;

begin;

-- 1) Centro de ayuda / Mis solicitudes (ciudadanos y conductores)
delete from public.solicitudes_ayuda;

-- 2) Alertas de residuos del mapa
delete from public.reportes;

-- 3) Registros e incidencias de conductores
delete from public.registros_campo;

-- 4) Incidencias de conductores (solo si la tabla existe)
do $$
begin
  if to_regclass('public.incidencias') is not null then
    execute 'delete from public.incidencias';
  end if;
end $$;

commit;

-- 5) Confirmación: deben quedar en 0
select 'solicitudes_ayuda' as tabla, count(*) as filas from public.solicitudes_ayuda
union all
select 'reportes', count(*) from public.reportes
union all
select 'registros_campo', count(*) from public.registros_campo;

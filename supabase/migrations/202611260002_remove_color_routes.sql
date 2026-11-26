-- Deja únicamente las seis rutas numeradas (RUTA I–VI) y elimina cualquier
-- rastro de las rutas de demostración identificadas por color.
-- Aplicar después de 202611260001_real_segregation_routes.sql. Es idempotente.

begin;

-- 1) Programaciones de demostración por color (ya no forman parte del sistema).
delete from public.asignaciones_rutas
where id::text like '11111111-%';

-- 2) Identificadores antiguos por color -> ruta numerada.
update public.asignaciones_rutas
set ruta_id = case ruta_id
    when 'ruta-verde' then 'ruta-1'
    when 'ruta-azul' then 'ruta-2'
    when 'ruta-violeta' then 'ruta-3'
    else ruta_id
  end
where ruta_id in ('ruta-verde', 'ruta-azul', 'ruta-violeta');

-- 3) Nombres antiguos por color -> número oficial de la ruta.
update public.asignaciones_rutas
set ruta_nombre = case ruta_id
    when 'ruta-1' then 'RUTA I'
    when 'ruta-2' then 'RUTA II'
    when 'ruta-3' then 'RUTA III'
    when 'ruta-4' then 'RUTA IV'
    when 'ruta-5' then 'RUTA V'
    when 'ruta-6' then 'RUTA VI'
    else ruta_nombre
  end
where lower(btrim(ruta_nombre)) in ('ruta verde', 'ruta azul', 'ruta violeta');

-- 4) Historial de pesajes: normaliza identificadores y nombres guardados.
do $$
begin
  if to_regclass('public.registros_pesaje') is not null then
    update public.registros_pesaje
    set ruta_id = case ruta_id
        when 'ruta-verde' then 'ruta-1'
        when 'ruta-azul' then 'ruta-2'
        when 'ruta-violeta' then 'ruta-3'
        else ruta_id
      end
    where ruta_id in ('ruta-verde', 'ruta-azul', 'ruta-violeta');

    update public.registros_pesaje
    set ruta_nombre = case ruta_id
        when 'ruta-1' then 'RUTA I'
        when 'ruta-2' then 'RUTA II'
        when 'ruta-3' then 'RUTA III'
        when 'ruta-4' then 'RUTA IV'
        when 'ruta-5' then 'RUTA V'
        when 'ruta-6' then 'RUTA VI'
        else ruta_nombre
      end
    where lower(btrim(ruta_nombre)) in ('ruta verde', 'ruta azul', 'ruta violeta');
  end if;
end $$;

-- 5) Registros de campo y tipificaciones: solo guardan ruta_id.
do $$
begin
  if to_regclass('public.registros_campo') is not null then
    update public.registros_campo
    set ruta_id = case ruta_id
        when 'ruta-verde' then 'ruta-1'
        when 'ruta-azul' then 'ruta-2'
        when 'ruta-violeta' then 'ruta-3'
        else ruta_id
      end
    where ruta_id in ('ruta-verde', 'ruta-azul', 'ruta-violeta');
  end if;

  if to_regclass('public.registros_residuos') is not null then
    update public.registros_residuos
    set ruta_id = case ruta_id
        when 'ruta-verde' then 'ruta-1'
        when 'ruta-azul' then 'ruta-2'
        when 'ruta-violeta' then 'ruta-3'
        else ruta_id
      end
    where ruta_id in ('ruta-verde', 'ruta-azul', 'ruta-violeta');
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

-- Alertas de geocerca solo para posiciones reales.
-- Apply after 202611290002_realtime_geofence_alerts.sql. Idempotente.
--
-- La simulación publica posiciones para que el mapa y la ETA tengan flota de
-- demostración, pero no debe crear alertas operativas. Solo las fuentes
-- 'celular' y 'rastreador' generan desvíos. Además se cierran las alertas
-- abiertas que dejó la simulación anterior.

begin;

create or replace function public.ecopillco_evaluar_geocerca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_geo record;
  v_dentro boolean;
  v_distancia numeric;
begin
  -- La flota simulada se muestra en el mapa, pero no genera alertas.
  if new.fuente = 'simulacion' then
    new.fuera_geocerca := false;
    new.distancia_ruta_m := null;
    new.desviacion_desde := null;
    new.geocerca_id := null;

    update public.alertas_geocerca
       set estado = 'resuelta',
           resuelta_en = now()
     where ruta_id = new.ruta_id
       and estado = 'abierta';

    return new;
  end if;

  select *
    into v_geo
    from public.geocercas_rutas
   where ruta_id = new.ruta_id
     and activa
   limit 1;

  if not found then
    new.fuera_geocerca := false;
    new.distancia_ruta_m := null;
    new.desviacion_desde := null;
    new.geocerca_id := null;
    return new;
  end if;

  select g.dentro, g.distancia_m
    into v_dentro, v_distancia
    from public.ecopillco_punto_en_geocerca(
      new.latitud,
      new.longitud,
      v_geo.poligono,
      v_geo.linea,
      v_geo.buffer_m
    ) as g;

  new.geocerca_id := v_geo.id;
  new.distancia_ruta_m := v_distancia;

  if v_dentro then
    new.fuera_geocerca := false;
    new.desviacion_desde := null;

    update public.alertas_geocerca
       set estado = 'resuelta',
           resuelta_en = now(),
           ultima_posicion_en = now(),
           latitud = new.latitud,
           longitud = new.longitud,
           distancia_ruta_m = v_distancia
     where ruta_id = new.ruta_id
       and estado = 'abierta';
  else
    if new.fuera_geocerca is not true then
      new.fuera_geocerca := true;
      new.desviacion_desde := now();

      insert into public.alertas_geocerca (
        ruta_id, vehiculo, conductor_id, conductor_nombre,
        latitud, longitud, distancia_ruta_m, estado,
        detectada_en, ultima_posicion_en
      ) values (
        new.ruta_id, new.vehiculo, new.conductor_id, new.conductor_nombre,
        new.latitud, new.longitud, v_distancia, 'abierta',
        now(), now()
      )
      on conflict do nothing;
    else
      update public.alertas_geocerca
         set latitud = new.latitud,
             longitud = new.longitud,
             distancia_ruta_m = v_distancia,
             ultima_posicion_en = now()
       where ruta_id = new.ruta_id
         and estado = 'abierta';
    end if;
  end if;

  return new;
end;
$$;
revoke all on function public.ecopillco_evaluar_geocerca() from public, anon, authenticated;

-- Cierra las alertas que ya había creado la simulación.
update public.alertas_geocerca
   set estado = 'resuelta',
       resuelta_en = now()
 where estado = 'abierta'
   and (conductor_nombre ilike '%simulaci%' or vehiculo ~* '^EP-');

-- Limpia el estado de desvío de las posiciones simuladas existentes.
update public.posiciones_flota
   set fuera_geocerca = false,
       distancia_ruta_m = null,
       desviacion_desde = null,
       geocerca_id = null
 where fuente = 'simulacion'
   and (fuera_geocerca or distancia_ruta_m is not null);

notify pgrst, 'reload schema';
commit;

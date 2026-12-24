-- Módulo 1 — Bloquear la simulación del panel una vez que hay GPS real.
-- Apply after 202612190001_gps_devices.sql in the Supabase SQL Editor.
-- Este archivo es idempotente.
--
-- La simulación del panel publicaba posiciones de demostración en
-- `posiciones_flota`. Cuando ya hay rastreadores reales, esas filas confunden
-- en el mapa. Este trigger descarta cualquier escritura con
-- `fuente = 'simulacion'`, de modo que las rutas sin equipo quedan sin señal
-- (sin fila) en lugar de mostrar un camión simulado.

begin;

create or replace function public.ecopillco_block_simulation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.fuente = 'simulacion' then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.ecopillco_block_simulation() from public, anon, authenticated;

drop trigger if exists ecopillco_block_simulation on public.posiciones_flota;
create trigger ecopillco_block_simulation
  before insert or update on public.posiciones_flota
  for each row execute function public.ecopillco_block_simulation();

-- Limpia las filas simuladas que ya existían.
delete from public.posiciones_flota where fuente = 'simulacion';

comment on function public.ecopillco_block_simulation() is
  'Descarta escrituras de simulación en posiciones_flota: con GPS real, las rutas sin equipo quedan sin señal.';

notify pgrst, 'reload schema';
commit;

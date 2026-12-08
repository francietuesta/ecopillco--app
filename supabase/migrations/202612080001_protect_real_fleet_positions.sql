-- Módulo 1 · Prioridad de la posición real del celular sobre la simulación.
--
-- El panel administrativo publica una flota de demostración en
-- `posiciones_flota`; si un conductor está enviando su GPS real, esa fila no
-- debe sobrescribirse con la simulación. El trigger conserva la posición real
-- mientras tenga menos de 3 minutos de antigüedad.
--
-- Este archivo es idempotente: se puede re-ejecutar sin efectos secundarios.

begin;

create or replace function public.ecopillco_protect_real_fleet_position()
returns trigger
language plpgsql
as $$
begin
  if old.fuente = 'celular'
     and new.fuente = 'simulacion'
     and old.actualizado_en > now() - interval '3 minutes' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists ecopillco_protect_real_fleet_position on public.posiciones_flota;
create trigger ecopillco_protect_real_fleet_position
  before update on public.posiciones_flota
  for each row execute function public.ecopillco_protect_real_fleet_position();

comment on function public.ecopillco_protect_real_fleet_position() is
  'Mantiene la última posición real del celular cuando la simulación del panel intenta sobrescribirla.';

notify pgrst, 'reload schema';
commit;

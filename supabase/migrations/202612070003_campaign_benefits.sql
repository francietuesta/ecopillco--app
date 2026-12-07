-- Módulo 4 — Campañas de beneficios.
-- Promociones de comercios aliados que el administrador publica y que los
-- ciudadanos ven en la sección Beneficios (ruta `/promotions`).
-- Es idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.campanas_beneficios (
  id uuid primary key default gen_random_uuid(),
  comercio text not null,
  descuento text not null,
  descripcion text not null default '',
  categoria text not null default 'comercios'
    check (categoria in ('comercios', 'servicios', 'eventos')),
  distrito text not null default 'Pillcomarca',
  vigencia_inicio date not null default current_date,
  vigencia_fin date not null default current_date,
  codigo text not null default '',
  imagen_url text,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campanas_beneficios_comercio_len
    check (char_length(btrim(comercio)) between 2 and 120),
  constraint campanas_beneficios_descuento_len
    check (char_length(btrim(descuento)) between 2 and 60),
  constraint campanas_beneficios_descripcion_len
    check (char_length(descripcion) <= 500),
  constraint campanas_beneficios_distrito_len
    check (char_length(btrim(distrito)) between 1 and 60),
  constraint campanas_beneficios_fechas_validas
    check (vigencia_fin >= vigencia_inicio),
  constraint campanas_beneficios_codigo_len
    check (char_length(codigo) <= 60)
);

create index if not exists campanas_beneficios_vigencia_idx
  on public.campanas_beneficios (activa, vigencia_inicio, vigencia_fin);
create index if not exists campanas_beneficios_distrito_idx
  on public.campanas_beneficios (distrito, activa);

create or replace function public.ecopillco_touch_campana_beneficio()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_campana_beneficio() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_campana_beneficio on public.campanas_beneficios;
create trigger ecopillco_touch_campana_beneficio
  before update on public.campanas_beneficios
  for each row execute function public.ecopillco_touch_campana_beneficio();

alter table public.campanas_beneficios enable row level security;
revoke all on public.campanas_beneficios from anon, authenticated;
grant select on public.campanas_beneficios to anon, authenticated;
grant insert, update, delete on public.campanas_beneficios to authenticated;

drop policy if exists ecopillco_read_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_read_benefit_campaigns on public.campanas_beneficios
  for select to anon, authenticated
  using (true);

drop policy if exists ecopillco_manage_benefit_campaigns on public.campanas_beneficios;
create policy ecopillco_manage_benefit_campaigns on public.campanas_beneficios
  for all to authenticated
  using (public.ecopillco_has_permission('campanas'))
  with check (public.ecopillco_has_permission('campanas'));

-- Campañas iniciales de demostración.
insert into public.campanas_beneficios
  (id, comercio, descuento, descripcion, categoria, distrito,
   vigencia_inicio, vigencia_fin, codigo, activa)
values
  ('55555555-5555-4555-8555-555555555501',
   'EcoMarket Los Pinos', '15% OFF',
   'En productos ecológicos y biodegradables.',
   'comercios', 'Pillcomarca', current_date - 15, current_date + 45,
   'ECO-PINOS-15', true),
  ('55555555-5555-4555-8555-555555555502',
   'LavaCar El Trébol', '20% OFF',
   'Lavado ecológico vehicular con ahorro de agua.',
   'servicios', 'Pillcomarca', current_date - 15, current_date + 30,
   'TREBOL-20OFF', true),
  ('55555555-5555-4555-8555-555555555503',
   'Feria Verde Municipal', 'Ingreso libre',
   'Intercambia botellas plásticas por plantas y abono orgánico.',
   'eventos', 'Huánuco', current_date - 5, current_date + 20,
   'FERIA-VERDE-2026', true),
  ('55555555-5555-4555-8555-555555555504',
   'Café Orgánico Pillco', '10% OFF',
   'En bebidas calientes presentando tu constancia de reciclaje.',
   'comercios', 'Pillcomarca', current_date - 15, current_date + 60,
   'CAFE-VERDE-10', true)
on conflict (id) do nothing;

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

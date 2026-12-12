-- Calificaciones del servicio de recolección.
-- El ciudadano valora de 1 a 5 estrellas desde «Tu opinión cuenta» y el panel
-- administrativo las revisa en la sección «Calificaciones».
-- Idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.calificaciones (
  id uuid primary key default gen_random_uuid(),
  estrellas integer not null check (estrellas between 1 and 5),
  comentario text,
  created_at timestamptz not null default now()
);

alter table public.calificaciones add column if not exists usuario_id uuid;
alter table public.calificaciones add column if not exists nombre text;
alter table public.calificaciones add column if not exists comentario text;

create index if not exists calificaciones_fecha_idx
  on public.calificaciones (created_at desc);
create index if not exists calificaciones_estrellas_idx
  on public.calificaciones (estrellas, created_at desc);

alter table public.calificaciones enable row level security;

revoke all on public.calificaciones from anon;
grant select, insert on public.calificaciones to authenticated;
grant select, insert, update, delete on public.calificaciones to authenticated;

drop policy if exists ecopillco_rating_insert on public.calificaciones;
create policy ecopillco_rating_insert on public.calificaciones
  for insert to authenticated
  with check (usuario_id is null or usuario_id = auth.uid());

drop policy if exists ecopillco_rating_read_own on public.calificaciones;
create policy ecopillco_rating_read_own on public.calificaciones
  for select to authenticated
  using (usuario_id = auth.uid());

drop policy if exists ecopillco_rating_read_panel on public.calificaciones;
create policy ecopillco_rating_read_panel on public.calificaciones
  for select to authenticated
  using (public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_rating_manage_panel on public.calificaciones;
create policy ecopillco_rating_manage_panel on public.calificaciones
  for delete to authenticated
  using (public.ecopillco_has_permission('reportes'));

grant usage on schema public to authenticated;
notify pgrst, 'reload schema';
commit;

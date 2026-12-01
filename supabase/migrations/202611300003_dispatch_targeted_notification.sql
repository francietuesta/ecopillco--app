-- EcoPillco — Aviso de despacho dirigido a una cuadrilla concreta.
-- Agrega el destino por usuario a las notificaciones y una RPC para listar
-- cuentas de conductor/cuadrilla desde el panel.

begin;

alter table public.notificaciones
  add column if not exists usuario_id uuid references auth.users (id) on delete cascade;

alter table public.reportes
  add column if not exists asignado_usuario_id uuid references auth.users (id) on delete set null;

create index if not exists notificaciones_usuario_destino_idx
  on public.notificaciones (usuario_id, created_at desc)
  where usuario_id is not null;

-- Lectura: avisos públicos (usuario_id nulo) para todos; los dirigidos solo
-- para su destinatario; los administradores/supervisores ven todo.
drop policy if exists ecopillco_read_notifications on public.notificaciones;
create policy ecopillco_read_notifications on public.notificaciones
  for select to anon, authenticated
  using (
    usuario_id is null
    or (
      auth.uid() is not null
      and (
        usuario_id = auth.uid()
        or public.ecopillco_has_permission('avisos')
      )
    )
  );

create or replace function public.ecopillco_field_accounts()
returns table (id uuid, nombre text, rol text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.nombre, u.rol::text
  from public.usuarios u
  where lower(btrim(u.rol::text)) in ('conductor', 'cuadrilla')
    and coalesce(u.activo, true)
    and public.ecopillco_has_permission('reportes')
  order by u.nombre;
$$;
revoke all on function public.ecopillco_field_accounts() from public, anon;
grant execute on function public.ecopillco_field_accounts() to authenticated;

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

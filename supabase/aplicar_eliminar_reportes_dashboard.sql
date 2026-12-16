-- Eliminar reportes desde el dashboard (alertas, solicitudes e incidencias) · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Idempotente: se puede volver a ejecutar.

begin;

-- 1) Alertas de residuos
grant delete on public.reportes to authenticated;
drop policy if exists ecopillco_delete_reports on public.reportes;
create policy ecopillco_delete_reports on public.reportes for delete to authenticated
  using (public.ecopillco_has_permission('reportes'));

-- 2) Solicitudes de ayuda / reportes de incidentes
grant delete on public.solicitudes_ayuda to authenticated;
drop policy if exists ecopillco_delete_support_requests on public.solicitudes_ayuda;
create policy ecopillco_delete_support_requests on public.solicitudes_ayuda for delete to authenticated
  using (public.ecopillco_has_permission('reportes'));

-- 3) Incidencias / registros de campo de conductores
grant delete on public.registros_campo to authenticated;
drop policy if exists ecopillco_delete_field_records on public.registros_campo;
create policy ecopillco_delete_field_records on public.registros_campo for delete to authenticated
  using (public.ecopillco_has_permission('reportes'));

notify pgrst, 'reload schema';
commit;

-- Eliminar reportes desde el panel administrativo · EcoPillco
-- Aplicar después de las migraciones de reportes y permisos.
-- Idempotente: se puede volver a ejecutar.
--
-- Habilita que el panel (usuarios con permiso "reportes") borre:
--   · alertas ciudadanas/de conductores (reportes)
--   · solicitudes de ayuda e incidentes de conductores (solicitudes_ayuda)
--   · incidencias registradas en campo (registros_campo)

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

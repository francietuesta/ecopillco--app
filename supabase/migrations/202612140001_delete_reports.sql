-- Eliminar reportes desde el panel administrativo · EcoPillco
-- Apply after 202612120001_photos_all_sections.sql in the Supabase SQL Editor.
-- Idempotente: se puede volver a ejecutar.
--
-- Habilita que el panel (solo administradores) borre alertas ciudadanas desde
-- la bandeja de "Reportes y Ayuda". Sin esta política, la app no tiene permiso
-- para eliminar filas de `reportes`.

begin;

grant delete on public.reportes to authenticated;

drop policy if exists ecopillco_delete_reports on public.reportes;
create policy ecopillco_delete_reports on public.reportes for delete to authenticated
  using (public.ecopillco_is_admin());

notify pgrst, 'reload schema';
commit;

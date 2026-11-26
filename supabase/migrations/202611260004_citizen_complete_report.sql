-- El vecino puede completar su propio reporte pendiente con los datos del punto
-- crítico (volumen, tipo de desecho y foto). No puede cambiar el estado ni
-- editar reportes ya validados o atendidos.
-- Apply after 202611260003_operations_team.sql. Es idempotente.

begin;

alter table public.reportes
  add column if not exists volumen text,
  add column if not exists tipo_desecho text;

grant update (volumen, tipo_desecho, foto_url) on public.reportes to authenticated;

drop policy if exists ecopillco_update_own_report on public.reportes;
create policy ecopillco_update_own_report on public.reportes for update to authenticated
  using (usuario_id = auth.uid() and estado = 'pendiente')
  with check (usuario_id = auth.uid() and estado = 'pendiente');

-- El guard restrictivo anterior exigía admin; ahora también permite al dueño
-- completar un reporte que sigue pendiente.
drop policy if exists ecopillco_report_update_guard on public.reportes;
create policy ecopillco_report_update_guard on public.reportes as restrictive for update to authenticated
  using (public.ecopillco_is_admin() or (usuario_id = auth.uid() and estado = 'pendiente'))
  with check (public.ecopillco_is_admin() or (usuario_id = auth.uid() and estado = 'pendiente'));

notify pgrst, 'reload schema';
commit;

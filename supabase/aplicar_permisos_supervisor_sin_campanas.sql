-- EcoPillco — Permisos del supervisor (sin campañas ni códigos QR).
-- Es idempotente y no usa begin/commit.

drop policy if exists ecopillco_support_select on public.solicitudes_ayuda;
create policy ecopillco_support_select on public.solicitudes_ayuda
  for select to authenticated
  using (public.ecopillco_has_permission('reportes') or usuario_id = auth.uid());

drop policy if exists ecopillco_support_update on public.solicitudes_ayuda;
create policy ecopillco_support_update on public.solicitudes_ayuda
  for update to authenticated
  using (public.ecopillco_has_permission('reportes'))
  with check (public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_read_field_records on public.registros_campo;
create policy ecopillco_read_field_records on public.registros_campo
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_field_select_guard on public.registros_campo;
create policy ecopillco_field_select_guard on public.registros_campo as restrictive
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_resolve_field_records on public.registros_campo;
create policy ecopillco_resolve_field_records on public.registros_campo
  for update to authenticated
  using (public.ecopillco_has_permission('reportes'))
  with check (public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_read_waste_typing on public.registros_residuos;
create policy ecopillco_read_waste_typing on public.registros_residuos
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_waste_select_guard on public.registros_residuos;
create policy ecopillco_waste_select_guard on public.registros_residuos as restrictive
  for select to authenticated
  using (
    conductor_id = auth.uid()
    or public.ecopillco_has_permission('reportes')
    or (
      tipo_registro = 'segregacion'
      and codigo_segregacion <> ''
      and codigo_segregacion = public.ecopillco_my_segregation_code()
    )
  );

drop policy if exists ecopillco_read_weighings on public.registros_pesaje;
create policy ecopillco_read_weighings on public.registros_pesaje
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_weighing_select_guard on public.registros_pesaje;
create policy ecopillco_weighing_select_guard on public.registros_pesaje as restrictive
  for select to authenticated
  using (conductor_id = auth.uid() or public.ecopillco_has_permission('reportes'));

drop policy if exists ecopillco_manage_notifications on public.notificaciones;
create policy ecopillco_manage_notifications on public.notificaciones
  for all to authenticated
  using (public.ecopillco_has_permission('avisos'))
  with check (public.ecopillco_has_permission('avisos'));

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';

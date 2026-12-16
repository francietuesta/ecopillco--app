-- Correo electrónico del vecino empadronado · EcoPillco
-- Aplicar después de 202612140002_padron_general_2026_completo.sql.
-- Idempotente: se puede volver a ejecutar.

begin;

alter table public.codigos_segregacion
  add column if not exists correo text;

notify pgrst, 'reload schema';
commit;

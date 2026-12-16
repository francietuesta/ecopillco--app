-- Agrega el correo electrónico al padrón de segregación · EcoPillco
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Idempotente: se puede volver a ejecutar.

begin;

alter table public.codigos_segregacion
  add column if not exists correo text;

notify pgrst, 'reload schema';
commit;

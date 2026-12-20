-- Tutoriales sin categoría.
-- La categoría ("En casa", "En tu calle", "Con tu comunidad") se retiró del
-- panel administrativo y de la app del ciudadano. Es idempotente.

begin;

drop index if exists public.tutoriales_categoria_idx;
alter table public.tutoriales drop column if exists categoria;

notify pgrst, 'reload schema';

commit;

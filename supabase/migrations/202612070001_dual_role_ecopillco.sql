-- Cuenta con acceso doble: panel administrativo y app del conductor.
-- Apply after 202611240005_admin_user_accounts.sql. Idempotente.
--
-- El cliente ya permite que una cuenta con rol administrativo entre como
-- conductor desde la app móvil (escribe el rol de vista en el dispositivo y
-- usa el mismo JWT). Este script garantiza que ecopillco@gmail.com tenga el
-- rol interno administrativo, que es el que exige el panel y las funciones RLS.
--
-- Si la cuenta todavía no existe en Supabase Auth, créala desde el panel
-- administrativo (Usuarios y Roles → Crear cuenta con acceso) con rol
-- Administrativo, o desde Supabase → Authentication → Users.

begin;

do $$
declare
  has_activo boolean;
begin
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'usuarios'
      and column_name = 'activo'
  ) into has_activo;

  if has_activo then
    update public.usuarios u
       set rol = 'administrativo',
           activo = true
      from auth.users a
     where a.id = u.id
       and (
         lower(btrim(coalesce(u.email, ''))) = 'ecopillco@gmail.com'
         or lower(a.email) = 'ecopillco@gmail.com'
       );
  else
    update public.usuarios u
       set rol = 'administrativo'
      from auth.users a
     where a.id = u.id
       and (
         lower(btrim(coalesce(u.email, ''))) = 'ecopillco@gmail.com'
         or lower(a.email) = 'ecopillco@gmail.com'
       );
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

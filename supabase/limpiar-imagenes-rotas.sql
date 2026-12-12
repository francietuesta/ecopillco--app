-- Limpieza de URLs de imagen muertas (blob:/file:/content:)
-- Ejecutar en Supabase → SQL Editor → New query → Run.
-- Las URLs blob: solo existen mientras la pestaña está abierta; al guardarse en
-- la base de datos quedan rotas y rompen la edición y la app.

do $$
declare
  r record;
begin
  for r in
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name in ('imagen_url', 'foto_url', 'evidencia_url', 'image_url')
  loop
    execute format(
      'update public.%I set %I = null where %I ~* ''^(blob|file|content):''',
      r.table_name, r.column_name, r.column_name
    );
    raise notice 'Limpiada %.%', r.table_name, r.column_name;
  end loop;
end $$;

notify pgrst, 'reload schema';

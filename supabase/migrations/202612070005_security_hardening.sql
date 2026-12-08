-- Endurecimiento de seguridad de EcoPillco.
-- Aplicar después de 202612070004_news_posts.sql.
-- Este archivo es idempotente: se puede volver a ejecutar.
--
-- Cambios:
--   1. El padrón (DNI, nombres, domicilios) deja de ser legible por cualquier
--      cuenta autenticada: solo supervisión, administración y personal de campo.
--   2. La vinculación del saldo exige que el DNI coincida con el del perfil y
--      no permite saltar de un código a otro sin desvincular primero.
--   3. Registro de eventos de seguridad y auditoría de cambios de rol/estado.
--   4. Límites de subida (tipo y tamaño) y políticas de Storage por propietario.
--   5. Validaciones de servidor (longitudes, coordenadas, pesos) y límite de
--      reportes ciudadanos por minuto/día.
--   6. Permisos mínimos sobre funciones internas.

begin;

/* ---------------------------------------------------------------------------
 * 1. El padrón solo lo ve el personal autorizado
 * ------------------------------------------------------------------------- */

drop policy if exists ecopillco_read_segregation_codes on public.codigos_segregacion;
create policy ecopillco_read_segregation_codes on public.codigos_segregacion
  for select to authenticated
  using (public.ecopillco_is_manager() or public.ecopillco_is_field_operator());

-- Las funciones de vinculación y de saldo son `security definer`, así que el
-- ciudadano sigue pudiendo reclamar su propio código sin leer el padrón.
revoke all on public.codigos_segregacion from anon;
grant select on public.codigos_segregacion to authenticated;

/* ---------------------------------------------------------------------------
 * 2. Registro de eventos de seguridad
 * ------------------------------------------------------------------------- */

create table if not exists public.security_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  event text not null,
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'critical')),
  actor_id uuid,
  subject text,
  detail jsonb not null default '{}'::jsonb
);

create index if not exists security_events_created_idx
  on public.security_events (created_at desc);
create index if not exists security_events_actor_idx
  on public.security_events (actor_id, created_at desc);
create index if not exists security_events_event_idx
  on public.security_events (event, created_at desc);

alter table public.security_events enable row level security;
revoke all on public.security_events from anon, authenticated;
grant select on public.security_events to authenticated;

drop policy if exists ecopillco_read_security_events on public.security_events;
create policy ecopillco_read_security_events on public.security_events
  for select to authenticated
  using (public.ecopillco_is_manager());

-- Solo las funciones del servidor escriben en la bitácora. Se revoca a los
-- clientes para que nadie pueda inundar la tabla con eventos falsos.
create or replace function public.ecopillco_log_security_event(
  p_event text,
  p_severity text,
  p_subject text,
  p_detail jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.security_events (event, severity, actor_id, subject, detail)
  values (
    left(coalesce(p_event, 'unknown'), 80),
    case when p_severity in ('info', 'warning', 'critical') then p_severity else 'info' end,
    auth.uid(),
    left(coalesce(p_subject, ''), 160),
    coalesce(p_detail, '{}'::jsonb)
  );
$$;
revoke all on function public.ecopillco_log_security_event(text, text, text, jsonb)
  from public, anon, authenticated;

/* Auditoría de cambios de rol, estado, permisos y DNI. */
create or replace function public.ecopillco_audit_usuario_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Se leen como JSONB para que el trigger funcione aunque alguna columna
  -- opcional (permisos, dni, email) todavía no exista en una instalación vieja.
  v_old jsonb := to_jsonb(old);
  v_new jsonb;
begin
  if tg_op = 'DELETE' then
    insert into public.security_events (event, severity, actor_id, subject, detail)
    values (
      'usuario_eliminado', 'critical', auth.uid(), old.id::text,
      jsonb_build_object('email', v_old -> 'email', 'rol', v_old -> 'rol', 'activo', v_old -> 'activo')
    );
    return old;
  end if;

  v_new := to_jsonb(new);

  if (v_new -> 'rol') is distinct from (v_old -> 'rol')
    or (v_new -> 'activo') is distinct from (v_old -> 'activo')
    or (v_new -> 'permisos') is distinct from (v_old -> 'permisos')
    or (v_new -> 'dni') is distinct from (v_old -> 'dni') then
    insert into public.security_events (event, severity, actor_id, subject, detail)
    values (
      'usuario_modificado',
      case when (v_new -> 'rol') is distinct from (v_old -> 'rol') then 'critical' else 'warning' end,
      auth.uid(),
      new.id::text,
      jsonb_build_object(
        'rol_anterior', v_old -> 'rol',
        'rol_nuevo', v_new -> 'rol',
        'activo_anterior', v_old -> 'activo',
        'activo_nuevo', v_new -> 'activo',
        'permisos_anteriores', v_old -> 'permisos',
        'permisos_nuevos', v_new -> 'permisos',
        'dni_anterior', v_old -> 'dni',
        'dni_nuevo', v_new -> 'dni'
      )
    );
  end if;
  return new;
end;
$$;
revoke all on function public.ecopillco_audit_usuario_change() from public, anon, authenticated;

drop trigger if exists ecopillco_audit_usuario_change on public.usuarios;
create trigger ecopillco_audit_usuario_change
  after update or delete on public.usuarios
  for each row execute function public.ecopillco_audit_usuario_change();

/* ---------------------------------------------------------------------------
 * 3. Vinculación del saldo: DNI propio y sin saltos entre códigos
 * ------------------------------------------------------------------------- */

-- Un DNI no puede pertenecer a dos cuentas. Si el padrón ya trae duplicados la
-- migración no se detiene: avisa para que la administración los limpie.
do $$
begin
  create unique index if not exists usuarios_dni_uidx
    on public.usuarios (btrim(dni))
    where dni is not null and btrim(dni) <> '';
exception when unique_violation then
  raise warning 'EcoPillco: hay DNI duplicados en usuarios; revisa antes de confiar en la vinculación por DNI.';
end;
$$;

create or replace function public.ecopillco_link_segregation_code(p_codigo text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
  v_actual text;
  v_dni_cuenta text;
  v_intentos integer;
begin
  if v_user is null then
    raise exception 'SESION_REQUERIDA' using errcode = '42501';
  end if;

  if v_codigo !~ '^([0-9]{8}|ECO-SEG-[0-9]{4})$' then
    raise exception 'CODIGO_INVALIDO' using errcode = '22023';
  end if;

  select u.dni, u.codigo_segregacion
    into v_dni_cuenta, v_actual
  from public.usuarios u
  where u.id = v_user;

  if not found then
    raise exception 'CUENTA_NO_ENCONTRADA' using errcode = 'P0002';
  end if;

  -- Límite simple de intentos por cuenta (evita enumerar DNI del padrón).
  select count(*) into v_intentos
  from public.security_events e
  where e.actor_id = v_user
    and e.event = 'segregation_link_attempt'
    and e.created_at > now() - interval '1 hour';
  if v_intentos >= 10 then
    perform public.ecopillco_log_security_event(
      'segregation_link_rate_limited', 'warning', v_codigo,
      jsonb_build_object('intentos_ultima_hora', v_intentos)
    );
    raise exception 'DEMASIADOS_INTENTOS' using errcode = '54000';
  end if;

  if v_actual is not null and v_actual <> v_codigo then
    raise exception 'YA_TIENE_CODIGO' using errcode = '23505';
  end if;

  if not exists (
    select 1 from public.codigos_segregacion
    where (codigo = v_codigo or dni = v_codigo) and activo
  ) then
    perform public.ecopillco_log_security_event(
      'segregation_link_unknown', 'warning', v_codigo, '{}'::jsonb
    );
    raise exception 'CODIGO_NO_REGISTRADO' using errcode = '22023';
  end if;

  -- Un DNI solo puede vincularse si coincide con el DNI del perfil. Esto
  -- impide reclamar el saldo de un vecino escribiendo su DNI.
  if v_codigo ~ '^[0-9]{8}$' then
    if v_dni_cuenta is null or btrim(v_dni_cuenta) <> v_codigo then
      perform public.ecopillco_log_security_event(
        'segregation_link_dni_mismatch', 'critical', v_codigo, '{}'::jsonb
      );
      raise exception 'DNI_NO_COINCIDE' using errcode = '42501';
    end if;
  end if;

  if exists (
    select 1 from public.usuarios
    where codigo_segregacion = v_codigo and id <> v_user
  ) then
    raise exception 'CODIGO_YA_VINCULADO' using errcode = '23505';
  end if;

  update public.usuarios
  set codigo_segregacion = v_codigo
  where id = v_user;

  perform public.ecopillco_log_security_event(
    'segregation_link_attempt', 'info', v_codigo,
    jsonb_build_object('resultado', 'ok')
  );

  return v_codigo;
end;
$$;
revoke all on function public.ecopillco_link_segregation_code(text) from public, anon;
grant execute on function public.ecopillco_link_segregation_code(text) to authenticated;

/* ---------------------------------------------------------------------------
 * 4. Storage: límites y propiedad de los archivos
 * ------------------------------------------------------------------------- */

do $$
begin
  insert into storage.buckets (id, name, public)
  values
    ('reportes', 'reportes', true),
    ('evidencias', 'evidencias', true),
    ('campanas', 'campanas', true),
    ('novedades', 'novedades', true),
    ('avisos', 'avisos', true),
    ('incidencias', 'incidencias', true)
  on conflict (id) do nothing;
end;
$$;

update storage.buckets
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias');

-- Cada archivo pertenece a quien lo sube, sin importar la carpeta usada.
drop policy if exists ecopillco_storage_insert_own on storage.objects;
create policy ecopillco_storage_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and owner = auth.uid()
  );

drop policy if exists ecopillco_storage_update_own on storage.objects;
create policy ecopillco_storage_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_manager())
  )
  with check (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_manager())
  );

drop policy if exists ecopillco_storage_delete_own on storage.objects;
create policy ecopillco_storage_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('reportes', 'evidencias', 'campanas', 'novedades', 'avisos', 'incidencias')
    and (owner = auth.uid() or public.ecopillco_is_manager())
  );

/* ---------------------------------------------------------------------------
 * 5. Validaciones de servidor
 * ------------------------------------------------------------------------- */

-- Cada restricción va en su propio bloque: si un dato histórico la incumple,
-- se avisa y las demás validaciones sí se aplican.
do $$
begin
  alter table public.reportes drop constraint if exists reportes_descripcion_len;
  alter table public.reportes add constraint reportes_descripcion_len
    check (char_length(btrim(descripcion)) between 10 and 600);
exception when undefined_column or undefined_table or check_violation then
  raise warning 'EcoPillco: reportes_descripcion_len no se aplicó (columna ausente o datos históricos cortos).';
end;
$$;

do $$
begin
  alter table public.reportes drop constraint if exists reportes_coordenadas_validas;
  alter table public.reportes add constraint reportes_coordenadas_validas
    check (lat between -90 and 90 and lng between -180 and 180);
exception when undefined_column or undefined_table or check_violation then
  raise warning 'EcoPillco: reportes_coordenadas_validas no se aplicó (datos históricos fuera de rango).';
end;
$$;

do $$
begin
  alter table public.reportes drop constraint if exists reportes_volumen_len;
  alter table public.reportes add constraint reportes_volumen_len
    check (volumen is null or char_length(btrim(volumen)) <= 120);
exception when undefined_column or undefined_table or check_violation then
  raise warning 'EcoPillco: reportes_volumen_len no se aplicó (columna ausente o datos históricos largos).';
end;
$$;

do $$
begin
  alter table public.registros_residuos drop constraint if exists registros_residuos_peso_check;
  alter table public.registros_residuos add constraint registros_residuos_peso_check
    check (peso_kg is null or (peso_kg >= 0 and peso_kg <= 100000));
exception when undefined_column or undefined_table or check_violation then
  raise warning 'EcoPillco: registros_residuos_peso_check no se aplicó (columna ausente o pesos históricos inválidos).';
end;
$$;

-- Un ciudadano solo ve sus propios reportes. Administración/supervisión ven
-- todos; el personal de campo ve los que están pendientes de atender, no el
-- historial cerrado de otros vecinos.
drop policy if exists ecopillco_read_reports on public.reportes;
create policy ecopillco_read_reports on public.reportes
  for select to authenticated
  using (
    usuario_id = auth.uid()
    or public.ecopillco_has_permission('reportes')
    or (
      public.ecopillco_is_field_operator()
      and estado in ('pendiente', 'validado', 'en_atencion')
    )
  );

/* Límite de reportes ciudadanos para frenar spam y abuso del bucket. */
create or replace function public.ecopillco_rate_limit_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minute integer;
  v_day integer;
begin
  if auth.uid() is null then
    return new;
  end if;

  select count(*) into v_minute
  from public.reportes
  where usuario_id = auth.uid() and created_at > now() - interval '1 minute';
  if v_minute >= 10 then
    perform public.ecopillco_log_security_event(
      'report_rate_limited', 'warning', 'reportes',
      jsonb_build_object('ventana', '1m', 'cantidad', v_minute)
    );
    raise exception 'DEMASIADOS_REPORTES' using errcode = '54000';
  end if;

  select count(*) into v_day
  from public.reportes
  where usuario_id = auth.uid() and created_at > now() - interval '1 day';
  if v_day >= 100 then
    perform public.ecopillco_log_security_event(
      'report_rate_limited', 'warning', 'reportes',
      jsonb_build_object('ventana', '1d', 'cantidad', v_day)
    );
    raise exception 'DEMASIADOS_REPORTES' using errcode = '54000';
  end if;

  return new;
end;
$$;
revoke all on function public.ecopillco_rate_limit_reports() from public, anon, authenticated;

drop trigger if exists ecopillco_rate_limit_reports on public.reportes;
create trigger ecopillco_rate_limit_reports
  before insert on public.reportes
  for each row execute function public.ecopillco_rate_limit_reports();

/* ---------------------------------------------------------------------------
 * 6. Permisos mínimos sobre funciones internas
 * ------------------------------------------------------------------------- */

revoke all on function public.ecopillco_is_admin() from public, anon;
revoke all on function public.ecopillco_is_supervisor() from public, anon;
revoke all on function public.ecopillco_is_manager() from public, anon;
revoke all on function public.ecopillco_is_field_operator() from public, anon;
revoke all on function public.ecopillco_has_permission(text) from public, anon;

grant execute on function public.ecopillco_is_admin() to authenticated;
grant execute on function public.ecopillco_is_supervisor() to authenticated;
grant execute on function public.ecopillco_is_manager() to authenticated;
grant execute on function public.ecopillco_is_field_operator() to authenticated;
grant execute on function public.ecopillco_has_permission(text) to authenticated;

notify pgrst, 'reload schema';
commit;

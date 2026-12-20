-- Tutoriales de convivencia administrables desde el panel.
-- El administrador crea, edita, publica u oculta tutoriales en el panel
-- (`/admin-dashboard` → «Tutoriales») y los ciudadanos leen los activos en
-- la sección «Tutoriales» de la app (`/tutorials`).
-- Es idempotente: se puede ejecutar varias veces.

begin;

create table if not exists public.tutoriales (
  id text primary key default (gen_random_uuid()::text),
  titulo text not null,
  resumen text not null,
  introduccion text not null default '',
  imagen_url text,
  categoria text not null default 'casa'
    check (categoria in ('casa', 'calle', 'comunidad')),
  icono text not null default '📘',
  minutos integer not null default 4
    check (minutos between 1 and 120),
  pasos text[] not null default '{}'::text[],
  consejos text[] not null default '{}'::text[],
  orden integer not null default 0
    check (orden between 0 and 9999),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tutoriales_titulo_len
    check (char_length(btrim(titulo)) between 3 and 160),
  constraint tutoriales_resumen_len
    check (char_length(btrim(resumen)) between 5 and 300),
  constraint tutoriales_intro_len
    check (char_length(introduccion) <= 2000),
  constraint tutoriales_pasos_len
    check (cardinality(pasos) between 1 and 30),
  constraint tutoriales_consejos_len
    check (cardinality(consejos) <= 30)
);

create index if not exists tutoriales_publicados_idx
  on public.tutoriales (activo, orden asc, created_at asc);
create index if not exists tutoriales_categoria_idx
  on public.tutoriales (categoria, activo, orden asc);

create or replace function public.ecopillco_touch_tutorial()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ecopillco_touch_tutorial() from public, anon, authenticated;

drop trigger if exists ecopillco_touch_tutorial on public.tutoriales;
create trigger ecopillco_touch_tutorial
  before update on public.tutoriales
  for each row execute function public.ecopillco_touch_tutorial();

-- Nuevo permiso del panel. Los administradores lo reciben automáticamente
-- porque `ecopillco_has_permission` siempre devuelve true para ellos.
create or replace function public.ecopillco_all_permissions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'monitoreo', 'programacion', 'reportes', 'usuarios', 'campanas',
    'novedades', 'tutoriales', 'segregacion', 'equipo', 'exportaciones',
    'avisos', 'puntos'
  ]::text[];
$$;
revoke all on function public.ecopillco_all_permissions() from public, anon, authenticated;

alter table public.tutoriales enable row level security;
revoke all on public.tutoriales from anon, authenticated;
grant select on public.tutoriales to anon, authenticated;
grant insert, update, delete on public.tutoriales to authenticated;

drop policy if exists ecopillco_read_tutoriales on public.tutoriales;
create policy ecopillco_read_tutoriales on public.tutoriales
  for select to anon, authenticated
  using (activo = true or public.ecopillco_has_permission('tutoriales'));

drop policy if exists ecopillco_manage_tutoriales on public.tutoriales;
create policy ecopillco_manage_tutoriales on public.tutoriales
  for all to authenticated
  using (public.ecopillco_has_permission('tutoriales'))
  with check (public.ecopillco_has_permission('tutoriales'));

-- Tutoriales iniciales (los mismos que trae la app como respaldo local).
insert into public.tutoriales
  (id, titulo, resumen, introduccion, categoria, icono, minutos, pasos, consejos, orden, activo)
values
  ('separar-bolsas', 'Separa tus residuos en dos bolsas', 'El hábito más simple y el que más ayuda: una bolsa para aprovechables y otra para lo no aprovechable.', 'Separar en casa toma menos de un minuto al día y evita que materiales que sí sirven terminen en el relleno sanitario.', 'casa', '🗑️', 4, array['Ten dos bolsas o tachos: uno para aprovechables (plástico, papel, cartón, vidrio, metal) y otro para lo no aprovechable.', 'Enjuaga rápido los envases con restos de comida y déjalos secar.', 'Aplasta botellas y cajas para que ocupen menos espacio.', 'Saca cada bolsa el día y horario que corresponde a tu zona.', 'Mantén los restos de comida aparte, para compost o para la bolsa de no aprovechables.']::text[], array['No mezcles pañales, pilas ni medicamentos con los aprovechables.', 'Una bolsa bien separada vale más: se recupera más material y los recicladores pueden venderlo.', 'Enseña el hábito a los niños con un dibujo o color distinto en cada tacho.']::text[], 1, true),
  ('organicos', 'Convierte tus restos de comida en compost', 'Cáscaras, restos de verduras y café pueden volver a la tierra en lugar de convertirse en basura.', 'Hasta la mitad de la basura de una casa son restos orgánicos. Compostarlos reduce olores, moscas y el volumen de tus bolsas.', 'casa', '🥬', 6, array['Junta solo restos vegetales: cáscaras, hojas, restos de frutas y verduras, café y té.', 'Usa un balde con tapa o una compostera en un lugar ventilado.', 'Alterna capas de restos húmedos con hojas secas o tierra.', 'Remueve cada semana y mantén la mezcla húmeda, sin encharcar.', 'En 2 o 3 meses tendrás abono para tus plantas o tu jardín.']::text[], array['No agregues carne, huesos, lácteos ni aceite: atraen moscas y mal olor.', 'Si no tienes jardín, comparte el abono con un vecino o con el vivero del distrito.', 'Un balde pequeño bajo el lavadero puede reducir casi la mitad de tu basura diaria.']::text[], 2, true),
  ('reciclables', 'Prepara plásticos, papel y vidrio para reciclar', 'Limpios, secos y compactados, estos materiales se pueden recuperar y volver a usarse.', 'Un envase con comida o un papel con aceite ya no se puede reciclar. Prepararlos bien multiplica su valor.', 'casa', '🧴', 5, array['Vacía y enjuaga botellas, frascos y latas; deja que se sequen.', 'Separa el papel y cartón limpio; no los mojes ni los mezcles con comida.', 'Retira tapas y etiquetas cuando sea fácil hacerlo.', 'Compacta cajas y botellas para ahorrar espacio.', 'Entrega todo en la bolsa de aprovechables el día de recolección.']::text[], array['El papel sucio con comida o aceite no se recicla.', 'El vidrio roto debe ir envuelto en papel y rotulado para proteger a quien lo manipula.', 'Aerosoles y envases de pintura van con residuos peligrosos, no con reciclables.']::text[], 3, true),
  ('peligrosos', 'Pilas, medicamentos y residuos peligrosos', 'Un solo elemento mal botado puede contaminar mucha agua. Estos residuos necesitan un punto especial.', 'Pilas, medicamentos vencidos, pinturas y focos ahorradores no van con la basura común: requieren un manejo distinto.', 'casa', '🔋', 4, array['Guarda pilas, baterías, medicamentos vencidos, pinturas y aerosoles en un envase cerrado.', 'No los mezcles con la basura común ni los quemes.', 'Llévalos a los puntos de acopio del distrito o a la campaña de residuos peligrosos.', 'Si no hay una campaña cerca, consulta al Centro de Ayuda antes de desecharlos.', 'Nunca viertas aceite usado por el desagüe: guárdalo en una botella cerrada.']::text[], array['Una sola pila puede contaminar miles de litros de agua.', 'Las lámparas y focos ahorradores también necesitan manejo especial.', 'Mantén estos residuos fuera del alcance de los niños.']::text[], 4, true),
  ('reducir-plastico', 'Reduce el plástico de un solo uso', 'La mejor basura es la que no se genera. Pequeños cambios diarios hacen una gran diferencia.', 'Antes de pensar en reciclar, lo más útil es consumir menos plástico. Es más barato y reduce tu basura desde el origen.', 'casa', '🛍️', 4, array['Lleva tu bolsa de tela o carrito cuando vayas al mercado.', 'Usa botella o termo reutilizable en lugar de botellas descartables.', 'Di “sin cañita” y “sin bolsa” cuando no los necesites.', 'Prefiere envases grandes o productos a granel cuando sea posible.', 'Reutiliza frascos y cajas antes de comprar nuevos.']::text[], array['Una bolsa de tela puede reemplazar cientos de bolsas plásticas al año.', 'Evita el tecnopor para alimentos calientes: no se recicla y se rompe en microplásticos.', 'Comparte el cambio con tu familia: el hábito se contagia.']::text[], 5, true),
  ('sacar-dia', 'Saca tu basura solo el día de recolección', 'Sacarla antes llena las calles de bolsas, atrae animales y ensucia tu cuadra.', 'Dejar las bolsas en la vereda durante horas o días es una de las principales causas de puntos críticos y malos olores.', 'calle', '🗓️', 3, array['Consulta el cronograma de tu zona en la sección Cronograma.', 'Anota el día y la hora aproximada de paso del camión.', 'Saca tus bolsas solo cuando se acerque el horario indicado.', 'Déjalas en la vereda, sin obstruir puertas, rampas ni desagües.', 'Si te toca turno de noche, usa bolsas resistentes y bien cerradas.']::text[], array['Puedes seguir al camión en el mapa en vivo para saber cuándo baja por tu calle.', 'Si el camión ya pasó, espera el siguiente turno: no dejes la bolsa en la calle.', 'Activa los avisos de la app para recordar el día de recojo.']::text[], 6, true),
  ('bolsas-cerradas', 'Bolsas bien cerradas y fuera del alcance de animales', 'Un nudo simple evita que perros, moscas y roedores rieguen la basura por tu vereda.', 'Una bolsa abierta se rompe en minutos. Cerrarla bien protege tu cuadra y facilita el trabajo del camión.', 'calle', '🐕', 3, array['Usa bolsas resistentes, sin roturas ni restos líquidos.', 'Ciérralas con doble nudo y saca el aire antes de anudar.', 'No las llenes de más: una bolsa pesada se rompe al levantarla.', 'Guarda los residuos con olor en un tacho con tapa hasta el día de recojo.', 'Si hay animales en tu cuadra, deja las bolsas sobre un banquito o soporte.']::text[], array['Los restos de comida son los que más atraen animales: escúrrelos y ciérralos primero.', 'Un poco de cal o vinagre en el tacho ayuda a reducir olores.', 'Evita bolsas negras demasiado grandes: dificultan la separación.']::text[], 7, true),
  ('no-quemar', 'No quemes basura ni poda', 'El humo de plásticos y residuos afecta tus pulmones y los de tus vecinos, sobre todo niños y adultos mayores.', 'Quemar basura parece una solución rápida, pero libera sustancias tóxicas que se quedan en el aire de todo el barrio.', 'calle', '🔥', 4, array['No quemes bolsas, plásticos, llantas, cables ni envases.', 'No quemes hojas ni poda: entrégalas según el cronograma o llévalas a un punto de acopio.', 'Si ves una quema, avisa por Alerta Ciudadana con foto y ubicación.', 'Habla con tus vecinos sobre alternativas: compost, acopio o recojo del distrito.', 'Denuncia las quemas recurrentes para que el equipo de limpieza pueda intervenir.']::text[], array['Quemar plástico libera sustancias tóxicas que se quedan en el aire de tu barrio.', 'Una quema pequeña también contamina: no hay humo inofensivo.', 'El compost es la mejor salida para hojas y restos de jardín.']::text[], 8, true),
  ('acequias', 'No arrojes residuos a acequias, calles o terrenos', 'Los desagües y acequias se tapan con basura y el agua termina inundando viviendas.', 'Tu cuadra es parte del sistema de drenaje del distrito. Una bolsa en la acequia puede afectar a muchas familias.', 'calle', '🌊', 3, array['Nunca botes bolsas, envases ni escombros en acequias, canales o quebradas.', 'No dejes basura en terrenos vacíos ni en la vía pública.', 'Si ves un punto acumulado, repórtalo con foto desde la app.', 'Participa en las jornadas de limpieza de tu sector.', 'Guarda los escombros y coordina su recojo con el servicio de limpieza.']::text[], array['Una acequia limpia evita inundaciones en temporada de lluvias.', 'Los escombros no son residuos domiciliarios: no los dejes junto a las bolsas.', 'Si tu cuadra tiene un punto crítico recurrente, organízate con tus vecinos y reporten juntos.']::text[], 9, true),
  ('areas-comunes', 'Cuida los parques y áreas comunes', 'Los espacios que compartes también son tu casa: mantenerlos limpios beneficia a todos.', 'Un parque limpio es más seguro para los niños y más agradable para todo el barrio. El cuidado empieza por cada uno.', 'calle', '🌳', 3, array['Usa los tachos del parque y no dejes residuos en las bancas ni en el pasto.', 'Recoge los desechos de tu mascota y llévalos a un tacho.', 'No dejes bolsas de basura en la puerta del parque: espera el camión.', 'Respeta las áreas verdes y el mobiliario.', 'Participa en las faenas de limpieza de tu barrio.']::text[], array['Una bolsa olvidada atrae perros y se rompe en minutos.', 'Si encuentras un punto acumulado, repórtalo con foto.', 'Los parques limpios también atraen más visitantes y comercio local.']::text[], 10, true),
  ('reciclador', 'Respeta y apoya el trabajo de recicladores y conductores', 'Ellos recuperan material valioso y sostienen el sistema de limpieza de tu distrito.', 'El personal del camión y los recicladores trabajan todos los días, muchas veces bajo el sol o la lluvia. Su labor depende de tu colaboración.', 'comunidad', '🤝', 3, array['Entrega tus reciclables limpios, secos y separados: facilitas su trabajo.', 'Saca las bolsas en el horario acordado y no revuelvas lo que ya separaste.', 'Trata con respeto a recicladores y al personal del camión.', 'No dejes objetos punzantes sueltos: envuélvelos y avísalo.', 'Si ves una buena práctica, cuéntala en Calificar el servicio.']::text[], array['No retires material de las bolsas que otra persona ya separó.', 'Un saludo y un vaso de agua en días de calor también cuentan.', 'Enséñales a los niños que su trabajo es parte del cuidado de la ciudad.']::text[], 11, true),
  ('reportar', 'Reporta un punto crítico correctamente', 'Un reporte con foto y ubicación exacta permite que el equipo de limpieza actúe más rápido.', 'Reportar bien evita viajes perdidos y acelera la limpieza. Tú conoces tu calle mejor que nadie.', 'comunidad', '📍', 4, array['Abre Alerta Ciudadana y marca el punto exacto en el mapa.', 'Elige el tipo de problema: basura acumulada, escombros, quema o desagüe.', 'Describe lo que ves con tus palabras.', 'Adjunta una foto clara si puedes.', 'Envía el reporte y revisa su estado en la app.']::text[], array['No te expongas para tomar la foto: prioriza tu seguridad.', 'Un reporte por punto evita duplicados y agiliza la atención.', 'Si el problema es urgente o peligroso, llama al servicio de limpieza además de reportar.']::text[], 12, true),
  ('cronograma', 'Consulta el cronograma y los avisos de tu zona', 'Conoce el día, el turno y el camión que pasa por tu calle para no perder la recolección.', 'El cronograma puede cambiar por feriados o campañas. Revisarlo te evita sacar la basura en vano.', 'comunidad', '📅', 3, array['Abre la sección Cronograma desde el menú o el inicio.', 'Ubica tu zona: Cayhuayna o Pillcomarca centro.', 'Revisa el día, el turno y el tipo de residuo que corresponde.', 'Define tu punto de recolección para recibir la estimación del camión.', 'Activa los avisos para recordar la fecha.']::text[], array['Revisa los avisos de la app cuando haya feriados.', 'Sigue al camión en el mapa en vivo si tienes dudas del horario.', 'Guarda el cronograma en el calendario de tu celular.']::text[], 13, true)
on conflict (id) do nothing;

comment on table public.tutoriales is
  'Tutoriales de convivencia publicados desde el panel y visibles en la app del ciudadano.';
comment on column public.tutoriales.activo is
  'Si es false el tutorial queda oculto para los ciudadanos pero sigue disponible en el panel.';

grant usage on schema public to anon, authenticated;
notify pgrst, 'reload schema';
commit;

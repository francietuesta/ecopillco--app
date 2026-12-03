-- Catálogo de materiales del Manifiesto de Entrega de Residuos Inorgánicos.
-- Apply after 202611170007_waste_typing.sql. Idempotente.
--
-- La ficha municipal usa 22 columnas de materiales (cartón, plásticos, vidrio,
-- latas, papel, tetrapack, chatarra, fil, ollas, jebe, cobre y fierro).
-- La app conserva los valores antiguos para no romper filas históricas; las
-- filas nuevas usan los identificadores del manifiesto.

begin;

-- Elimina cualquier CHECK previo sobre tipo_material, sin depender del nombre
-- automático que PostgreSQL haya asignado en instalaciones antiguas.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.registros_residuos'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%tipo_material%'
  loop
    execute format('alter table public.registros_residuos drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.registros_residuos
  add constraint registros_residuos_tipo_material_valido
  check (tipo_material in (
    -- Valores históricos (se muestran con su equivalente nuevo en la app).
    'plastico', 'papel', 'carton', 'vidrio', 'metales',
    -- Bloque amarillo: cartón, plásticos, vidrio y papel.
    'carton_a', 'carton_b', 'plastico_duro', 'botella_vidrio',
    'plastico_pet', 'lata_entera', 'plastico_pvc', 'latas_entera', 'papel_mixto',
    -- Bloque celeste: aluminio, tetrapack y chatarra.
    'botella_plastico', 'recipiente_aluminio', 'latillas_chicas', 'tetrapack',
    'lechosos', 'chatarra', 'papel_blanco',
    -- Bloque rosado: fierro, cobre y otros metales.
    'fil_blanco', 'ollas', 'fil_color', 'jebe_manguera', 'cobre',
    'fierro_alambres',
    -- Categoría adicional.
    'otros'
  ));

comment on column public.registros_residuos.tipo_material is
  'Material del Manifiesto de Entrega de Residuos Inorgánicos. Conserva valores antiguos para filas históricas.';

notify pgrst, 'reload schema';
commit;

# EcoPillco

## Interfaz y acceso

- Diseño compartido en `src/constants/theme.ts` y `src/components/ui/app-ui.tsx`: fondo `#F4F6F8`, superficies blancas y acentos esmeralda.
- Contenedor adaptable con ancho máximo de 480 px en web; navegación ciudadana inferior y formularios desplazables en pantallas pequeñas.
- La ruta `/` dirige al login sin sesión, o al panel correspondiente al rol autenticado. Seleccionar una tarjeta de rol no inicia sesión.
- Se requiere una cuenta en **Supabase Auth** y un registro en **usuarios**, con `usuarios.id = auth.users.id`, `nombre` y `rol`. Roles admitidos: `ciudadano`, `conductor`/`recolector`, `administrativo`/`administrador`/`admin`.
- Se usan las variables `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`. La autorización de datos debe estar configurada con políticas RLS en Supabase; las protecciones de navegación son del cliente.
- Rutas y reportes consultan `rutas` y `reportes`. La calificación inserta en `calificaciones`. El registro de campo guarda **borradores locales**, sin simular envíos al servidor. Los contenidos municipales y beneficios siguen siendo un catálogo local de referencia.
- El Módulo 1 usa Leaflet 1.9.4 con teselas de OpenStreetMap (o un proxy propio de Google Map Tiles sin exponer la clave), en web y Android, con centro en `-9.9615, -76.2442`. Las seis rutas numeradas (RUTA I–VI), sus camiones, geocercas y horarios están identificados como simulados; los reportes sí se guardan en Supabase.
- **Usuarios y Roles:** exige una sesión real de Supabase con rol `administrativo` o `supervisor`. Ya no existe acceso local de demostración sin JWT: el panel no se abre sin una sesión válida y RLS es la última línea de defensa. Si la consulta falla, la sección muestra datos de ejemplo en modo solo lectura, pero no permite crear ni modificar cuentas.

## Seguridad

- Informe completo, hallazgos y acciones pendientes: [`docs/seguridad/INFORME-SEGURIDAD.md`](docs/seguridad/INFORME-SEGURIDAD.md).
- Antes de desplegar, aplica `supabase/migrations/202612070005_security_hardening.sql` y despliega las Edge Functions. Sin la migración, RLS sigue con las políticas antiguas.
- Solo `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` van al cliente. Cualquier otro secreto (Google, service role) debe quedarse en el servidor o en Supabase Vault.
- Pruebas de protección: `npm run test:security`.

## Registro ciudadano

- «Crear Cuenta» pide nombre completo, DNI (8 dígitos), fecha de nacimiento, celular (9 dígitos) y departamento, provincia y distrito de residencia. Las listas de ubicación son dependientes y usan el ubigeo INEI de `src/constants/peru-ubigeo.json` mediante `src/lib/ubigeo.ts`.
- Los datos viajan como metadatos de `auth.signUp`. La migración `202611290001_citizen_signup_profile_data.sql` los guarda en `usuarios` (`dni`, `fecha_nacimiento`, `telefono`, `departamento`, `provincia`, `distrito`). El trigger de alta crea primero el perfil y luego actualiza estos campos, así que una restricción antigua no bloquea la cuenta.
- El panel administrativo los muestra en **Usuarios y Roles → Cuentas del distrito** y la persona los ve en **Mi perfil**.

## Tipificación de residuos (Conductor / Cuadrilla)

- `src/app/waste-typing.tsx` es la vista del módulo y `src/components/waste-typing-form.tsx` el formulario reutilizable. Se abre desde «Mi recorrido» y desde «Registro Operativo».
- Una misma parada puede clasificar Plástico (PET/Duro), Papel, Cartón, Vidrio, Metales (Latas/Chatarra) y Otros Aprovechables. Cada categoría seleccionada registra su peso estimado en kg y un estado: Limpio/Seco, Mezclado o Contaminado.
- **Catálogo del manifiesto:** la tipificación de segregación usa las 22 columnas del Manifiesto de Entrega de Residuos Inorgánicos (Cartón A/B, Plástico duro, Botella vidrio, Plástico PET, Lata entera, Plástico PVC, Latas entera, Papel mixto, Botella plástico, Recipiente aluminio, Latillas chicas, Tetrapack, Lechosos, Chatarra, Papel blanco, FIL blanco, Ollas, FIL color, Jebe y manguera, Cobre, Fierro y alambres), agrupadas como en la ficha municipal. La migración `202612020003_segregation_manifest_materials.sql` habilita estos valores en `registros_residuos` y conserva los antiguos para filas históricas.
- Antes de confirmar se muestra el desglose por material, el total estimado y el número de categorías. La tipificación se guarda en `registros_residuos` con una fila detallada por material, agrupadas por `tipificacion_id`.
- **Segregación en origen (flujo secuencial obligatorio):** el padrón general 2026 viaja incluido en la app (`src/constants/padron-general.ts`) y el paso 1 es escanear el QR del DNI del vecino o escribir sus 8 dígitos. Mientras el DNI no figure activo en el padrón, el formulario de tipificación permanece oculto y bloqueado. Al reconocer al vecino se muestran su DNI, nombre, dirección y ruta, y recién entonces se habilitan los materiales, pesos, observaciones y la foto de evidencia. Los DNIs válidos se leen de `codigos_segregacion` y del padrón local para operar sin conexión; si la foto no puede subirse en el momento, se conserva localmente y se reintenta durante la sincronización.
- Si la tabla o la conexión no están disponibles, las filas quedan en una cola local del dispositivo y se reintentan automáticamente, igual que el Módulo 2.
- La migración `202611170007_waste_typing.sql` crea la tabla, índices y políticas RLS. Debe aplicarse después del Módulo 2 porque reutiliza `ecopillco_is_field_operator()`. La migración `202611240002_segregation_qr.sql` agrega `tipo_registro`, `codigo_segregacion`, `evidencia_url` y el padrón `codigos_segregacion` con 12 códigos de demostración.
- El escáner QR usa `expo-camera`, incluido en Expo Go. Un development build o APK ya instalado debe reconstruirse para incorporar el módulo nativo.
- **Saldo ecológico:** el ciudadano vincula su cuenta con su DNI (u el código `ECO-SEG` de su tarjeta) desde Inicio. Sus entregas de segregación se leen de `registros_residuos` y se convierten en kilos y eco-puntos con la regla provisional de `src/lib/citizen-balance.ts`. La migración `202611240008_segregation_account_balance.sql` agrega `usuarios.codigo_segregacion`, las funciones de vinculación y la política RLS para que cada vecino lea solo sus propias entregas. La migración `202612020004_segregation_dni_padron.sql` carga el padrón 2026 (601 DNIs) y permite vincular con DNI. Los descuentos de la sección Beneficios siguen siendo un catálogo de referencia sin canje automático.
- **Casas en el mapa:** el padrón guarda la ubicación de cada vivienda (`ruta_id`, `latitud`, `longitud`) y los mapas del conductor y del administrador dibujan las casas empadronadas dentro del recorrido del camión de segregación, junto a los puntos de acopio. Las casas se agrupan por cercanía (`🏠 N`) y el botón **«Ver todas»** encuadra todo el padrón; al acercar el mapa se separan las casas individuales. **El padrón (DNI, nombres, direcciones y coordenadas) ya no viaja en el bundle**: vive solo en Supabase (`codigos_segregacion`) y RLS lo restringe a administración, supervisión y personal de campo. `scripts/generate-padron-coordinates.mjs` sigue sirviendo para regenerar coordenadas, pero el resultado se carga en la base de datos, no en `src/constants`. En el panel, «Ubicar en mapa» permite corregir el punto exacto.


## Módulo 3: rutas y trazado interactivo

- La programación de cuadrillas está en `src/components/ui/route-programming.tsx` y se guarda en `asignaciones_rutas` (migraciones `202611180009`, `202611240006` y `202611250002`).
- El administrador dibuja el recorrido sobre el mapa compartido: **clic a clic** para marcar inicio y vértices, **mano alzada** para trazar sobre las calles y **editar vértices** para arrastrar los puntos. También puede deshacer el último punto, limpiar el trazo y centrar el mapa.
- Al terminar, el formulario se completa con el listado de waypoints, el GeoJSON LineString, la distancia estimada (haversine sobre el trazo simplificado con Douglas–Peucker) y un resumen de calles principales obtenido con geocodificación inversa de OpenStreetMap Nominatim (máximo 4 consultas separadas 1,1 s; requiere internet). El resumen es editable.
- El trazo se guarda por asignación (camión, turno y cuadrilla) en `recorrido` (jsonb), `resumen_ruta` y `distancia_m`. La vista `cronograma_distrital` los expone al público.
- El panel muestra una vista previa del trazo y su resumen. La app del conductor reemplaza la geometría de referencia por la dibujada al cargar su asignación, y el cronograma ciudadano permite abrir el recorrido en el mapa.
- Las seis rutas reales de recolección selectiva (RUTA I–VI, lunes a sábado, 06:30–13:00) se cargan con la migración `202611260001_real_segregation_routes.sql` y el catálogo `src/lib/route-catalog.ts`. La migración `202611260002_remove_color_routes.sql` elimina cualquier programación anterior con nombres de color y normaliza los identificadores a `ruta-1`…`ruta-6`. Los conductores y vehículos quedan por asignar desde el panel.

## Equipo operativo

- La pestaña **Equipo** del panel registra a los titulares y auxiliares de recolección con su nombre, celular, vehículo y rol (`src/components/ui/operations-team.tsx`), sin exigir que tengan una cuenta en la aplicación.
- La información se guarda en `equipo_operativo` con la migración `202611260003_operations_team.sql`; si la tabla o la conexión no están disponibles, se conserva una copia local en el dispositivo.
- Las cuentas de acceso (correo, contraseña, rol y suspensiones) siguen gestionándose aparte en **Usuarios y Roles**.

## Módulo 1: georreferenciación y pruebas por rol

- `src/lib/georeferencing.ts`: seis trazados aproximados de las rutas numeradas sobre la zona de Pillcomarca, puntos críticos y de reciclaje, interpolación por distancia y detección de geocerca por punto en polígono. No son rutas oficiales ni navegación vial certificada.
- `src/lib/simulation.tsx`: una flota compartida por las pantallas de cada sesión, actualizada cada segundo. La prueba acelera el tiempo ×5 a partir de una velocidad de referencia de 20 km/h. El recorrido se detiene al finalizar y los temporizadores se limpian al cerrar sesión.
- **Ciudadano:** selecciona una ruta, ve su camión y la estimación hasta una parada fija de referencia; puede abrir el formulario y tocar el mapa para guardar un punto en `reportes`.
- **Conductor:** tiene una asignación de prueba estable por ID de usuario. Iniciar/Finalizar controla su camión. Probar salida de geocerca desplaza el marcador fuera del polígono y muestra una alerta; volver a ruta la elimina.
- **Administrador:** ve las seis rutas numeradas y sus camiones simultáneamente, puede probar una alerta de geocerca, consultar usuarios y asignar reportes ciudadanos.
- Cada sesión tiene su propia simulación, que se reinicia al recargar o cambiar de cuenta. Mientras hay un recorrido activo, el conductor o el panel publican la última posición en `posiciones_flota` para calcular la ETA de los avisos «camión a 5 minutos»; el movimiento no se comparte entre pantallas de distintos dispositivos. Ver `docs/notificaciones-push.md`.
- Las rutas no dependen de registros previos en `rutas`; funcionan desde fixtures. Los reportes y usuarios requieren conexión real a Supabase y tienen estados de carga/error independientes del mapa.

### Cartografía web y Android

El renderizador HTML compartido (`src/lib/map-document.ts`) usa Leaflet fijado a la versión 1.9.4. En web los archivos de Leaflet se sirven localmente desde `public/leaflet` y se precargan desde `+html.tsx`, por lo que el iframe arranca sin depender de `unpkg.com`; el WebView nativo mantiene el CDN con verificación de integridad. La cartografía base se resuelve en `src/lib/georeferencing.ts` → `mapTiles()`, viaja dentro de la escena (`src/lib/map-scene.ts`) y se aplica en el documento. En web se monta en un iframe aislado; en Android/iOS, en `react-native-webview` (versión compatible instalada con `expo install`). Se actualizan posiciones sin recargar el documento ni recentrar el mapa en cada tick. Tocar selecciona coordenadas en ambas plataformas.

La app **no incrusta claves de API en el navegador**. Por defecto usa las teselas libres de OpenStreetMap. Si se quiere cartografía de Google, `server.js` expone `/api/map-tiles/:z/:x/:y` y lee la clave de `GOOGLE_MAPS_API_KEY` (variable solo del servidor); el build solo necesita `EXPO_PUBLIC_MAP_TILES_PROXY_URL=https://tu-dominio/api/map-tiles/{z}/{x}/{y}`. Nunca uses `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`: todo `EXPO_PUBLIC_*` termina en el bundle.

El mapa requiere internet para las teselas del proveedor elegido; en web Leaflet ya se sirve localmente y se precarga, así que la primera pintura no espera a un CDN externo. Si falla la cartografía se muestra un aviso y se puede reintentar; no se sustituye por una imagen ficticia. Para mayor tráfico usa un proveedor de teselas apropiado según su política de uso.

Expo Go incluye WebView. Los APK/dev builds anteriores necesitan recompilarse para incorporar este módulo nativo; `npm run build` solo genera la web. No se modifican manualmente carpetas nativas.

### Base de datos y roles

Ejecuta en el SQL Editor, en orden:

1. `supabase/migrations/202611170001_public_signup_profile.sql`
2. `supabase/migrations/202611170002_module_one_access.sql`
3. `supabase/migrations/202611170003_field_records.sql`
4. `supabase/migrations/202611170004_evidence_bucket.sql`
5. `supabase/migrations/202611170005_fix_signup_trigger.sql`
6. `supabase/migrations/202611170006_normalize_user_roles.sql`
7. `supabase/migrations/202611170007_waste_typing.sql`
8. `supabase/migrations/202611260001_public_signup_citizen_only.sql`

La primera migración crea o actualiza el trigger `handle_new_user` sobre `auth.users`, agrega la columna `email` a instalaciones antiguas de `usuarios` y sincroniza con `INSERT ... ON CONFLICT (id) DO NOTHING` las cuentas de Auth que aún no tienen perfil. Es idempotente: se puede volver a ejecutar para reparar cuentas existentes.

La segunda migración crea `reportes` si falta, agrega autor y fecha a tablas existentes, habilita RLS, permite leer el perfil propio (`id = auth.uid()`), permite crear únicamente el perfil propio con rol `ciudadano`, y conserva el acceso administrativo. Solo administradores consultan todos los perfiles y cambian el estado de reportes. El registro público admite únicamente Ciudadano; las cuentas de conductor y administrativo se crean desde el panel administrativo. La app nunca usa `SERVICE_ROLE_KEY`.

El RPC `ecopillco_ensure_public_profile` y el propio cliente pueden recuperar la fila de un usuario autenticado que tenga cuenta en Auth pero no en `usuarios`. El cliente usa primero el RPC y, si todavía no existe la fila, inserta su perfil por defecto como ciudadano; RLS impide que cree filas de otros usuarios o roles internos. Si el inicio de sesión muestra el aviso «No pudimos consultar ni crear tu perfil», vuelve a ejecutar las migraciones en orden y revisa que el trigger exista:

```sql
-- Debe devolver el trigger handle_new_user.
select tgname from pg_trigger
where tgrelid = 'auth.users'::regclass and not tgisinternal;

-- Debe listar id, nombre, rol, distrito, created_at y email.
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'usuarios'
order by ordinal_position;

-- Cuentas de Auth sin perfil público.
select u.id, u.email
from auth.users u
left join public.usuarios p on p.id = u.id
where p.id is null;
```

Si **Crear Cuenta** devuelve HTTP 500, revisa primero las columnas obligatorias de `usuarios` y el INSERT que ejecuta el trigger:

```sql
-- Columnas obligatorias sin valor por defecto.
select column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'usuarios'
order by ordinal_position;

-- Prueba del INSERT del trigger. Debe fallar solo por la clave foránea (id no
-- existe en auth.users). Un error NOT NULL identifica la columna que bloquea.
begin;
insert into public.usuarios (id, nombre, email, rol)
values (gen_random_uuid(), 'Prueba', 'prueba@example.com', 'conductor');
rollback;
```

Un error `null value in column ... violates not-null constraint` se corrige ejecutando `202611170005_fix_signup_trigger.sql`, que asigna valores por defecto a `distrito`/`created_at` y evita que un fallo del perfil bloquee el alta. Si el INSERT solo falla por la clave foránea, las columnas están bien y el HTTP 500 proviene del servicio de correo (SMTP) de GoTrue; revisa los logs de Auth (`Database error saving new user` vs. `Error sending confirmation email`).

Un error `violates check constraint "usuarios_rol_check"` significa que la tabla heredada solo acepta roles con otra grafía (por ejemplo `Ciudadano`/`Conductor`), mientras la app, el trigger y las políticas RLS usan `ciudadano`, `conductor` y `administrativo` en minúsculas. Ejecuta `202611170006_normalize_user_roles.sql`: reemplaza la restricción por una comparación sin distinción de mayúsculas, conserva los valores ya guardados y actualiza las funciones RLS para que también ignoren mayúsculas. No reescribe filas ni asume el tipo de la columna `rol`.

En instalaciones existentes, las columnas de `usuarios` deben seguir el contrato `id uuid` vinculado a Auth, `nombre`, `email` y `rol` (valores usados por la app). Revisa las políticas personalizadas existentes antes de aplicar migraciones. Las migraciones están versionadas en el repositorio; no se ejecutan automáticamente al compilar ni fueron aplicadas por el agente al servidor.

### Registro público

La pestaña **Crear Cuenta** registra Ciudadanos y Conductores con Supabase Auth.
Antes de habilitarla en producción, ejecuta
`supabase/migrations/202611170001_public_signup_profile.sql` en el **SQL Editor**
del proyecto Supabase. El trigger `handle_new_user` guarda `nombre`, `email` y
`rol` en la tabla existente `public.usuarios` con el ID de Auth, incluso si se
exige confirmar el correo. No acepta roles administrativos desde los metadatos
del registro. Conserva las políticas RLS del proyecto y comprueba que cada
usuario autenticado pueda leer su propio perfil. El archivo no modifica esas
políticas; la migración 002 sí crea la política de lectura propia.

Si Supabase entrega una sesión al registrarse, la app valida el perfil y abre
automáticamente el panel del rol. Si exige confirmar el correo, muestra las
instrucciones y vuelve a **Iniciar Sesión**; el usuario debe confirmar su correo
antes de acceder. La configuración actual usa acceso con contraseña y también
consume sesiones de confirmación en web cuando el enlace vuelve al login. En
Dokploy configura `SITE_URL=https://ecopillco.com` y permite
`https://ecopillco.com/login` en `ADDITIONAL_REDIRECT_URLS`, para evitar enlaces
que redirijan a localhost. SMTP debe estar operativo para confirmar cuentas.

#### Si falla Crear Cuenta

La app comprueba `/auth/v1/settings` antes del registro. Un **HTTP 404** en esa
ruta indica que la URL de `EXPO_PUBLIC_SUPABASE_URL` no está exponiendo la API
de Supabase; cambiar los campos del formulario o volver a ejecutar el SQL no
soluciona ese error.

- **Supabase Cloud:** usa la **Project URL** del proyecto y su clave pública
  correspondiente, disponibles en el panel de Supabase.
- **Servidor propio:** el dominio de la API debe apuntar al gateway de Supabase;
  el proxy inverso debe publicar las rutas `/auth/v1/*` y `/rest/v1/*`.
- Corrige las variables tanto en `.env` como en el hosting y vuelve a compilar y
  desplegar. Las variables `EXPO_PUBLIC_*` se incorporan al bundle durante el build.

La comprobación solo consulta ajustes públicos: no crea cuentas de prueba ni
muestra la clave de la API. Los mensajes distinguen URL incorrecta, clave
rechazada, registro deshabilitado, límites de solicitudes y fallos del servidor.

### Verificar y compilar

```sh
npm run lint
npx tsc --noEmit
npm run test:geo
npm run build
```

`npm run build` genera la web en `dist/`. Para ver esta versión en el dominio público hay que desplegarla en el hosting. Esta compilación web no modifica el APK existente en `public/ecopillco.apk`; Android requiere una nueva compilación nativa o una actualización OTA compatible.

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

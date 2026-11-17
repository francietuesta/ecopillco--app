# EcoPillco

## Interfaz y acceso

- Diseño compartido en `src/constants/theme.ts` y `src/components/ui/app-ui.tsx`: fondo `#F4F6F8`, superficies blancas y acentos esmeralda.
- Contenedor adaptable con ancho máximo de 480 px en web; navegación ciudadana inferior y formularios desplazables en pantallas pequeñas.
- La ruta `/` dirige al login sin sesión, o al panel correspondiente al rol autenticado. Seleccionar una tarjeta de rol no inicia sesión.
- Se requiere una cuenta en **Supabase Auth** y un registro en **usuarios**, con `usuarios.id = auth.users.id`, `nombre` y `rol`. Roles admitidos: `ciudadano`, `conductor`/`recolector`, `administrativo`/`administrador`/`admin`.
- Se usan las variables `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`. La autorización de datos debe estar configurada con políticas RLS en Supabase; las protecciones de navegación son del cliente.
- Rutas y reportes consultan `rutas` y `reportes`. La calificación inserta en `calificaciones`. El registro de campo guarda **borradores locales**, sin simular envíos al servidor. Los contenidos municipales y beneficios siguen siendo un catálogo local de referencia.
- El mapa web es ilustrativo. El mapa nativo muestra las coordenadas disponibles; no se simulan tiempos de llegada ni posiciones de camiones en vivo.

### Registro público

La pestaña **Crear Cuenta** registra Ciudadanos y Conductores con Supabase Auth.
Antes de habilitarla en producción, ejecuta
`supabase/migrations/202611170001_public_signup_profile.sql` en el **SQL Editor**
del proyecto Supabase. El trigger guarda `nombre`, `email` y `rol` en la tabla
existente `public.usuarios` con el ID de Auth, incluso si se exige confirmar el
correo. No acepta roles administrativos desde los metadatos del registro.
Conserva las políticas RLS del proyecto y comprueba que cada usuario autenticado
pueda leer su propio perfil. El archivo no modifica esas políticas.

Si Supabase entrega una sesión al registrarse, la app valida el perfil y abre
automáticamente el panel del rol. Si exige confirmar el correo, muestra las
instrucciones y vuelve a **Iniciar Sesión**; el usuario debe confirmar su correo
antes de acceder. La configuración actual usa acceso con contraseña y no
consume automáticamente sesiones del enlace de confirmación.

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

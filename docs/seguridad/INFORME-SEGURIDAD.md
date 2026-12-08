# Informe de seguridad de EcoPillco

Fecha: 7 de diciembre de 2026
Alcance: app Expo/React Native (web y Android), Supabase (Auth, Postgres, Storage y Edge Functions) y el servidor estático Express.

> Este informe separa lo que **ya quedó corregido en el código** de lo que **solo puede hacer una persona con acceso al panel de Supabase, a Google Cloud y al historial del repositorio**. Las acciones de la sección 4 son obligatorias: sin ellas la protección queda incompleta.

---

## 1. Resumen ejecutivo

Se encontraron **dos fallos críticos** que permitían entrar al panel administrativo sin credenciales legítimas y descargar datos personales de todo el padrón:

1. **Credenciales de administrador escritas en el código** y mostradas en la pantalla de login de escritorio (`francietuesta1@gmail.com` + contraseña). Además existía una **sesión administrativa local sin JWT** que RLS no podía validar.
2. **El padrón completo (DNI, nombres, domicilios y coordenadas de casas) viajaba dentro del bundle JavaScript**, por lo que cualquier visitante podía extraerlo. Una cuenta autenticada cualquiera también podía leer toda la tabla `codigos_segregacion` y reclamar el DNI de otra persona.

También se corrigieron: políticas de Storage abiertas, Edge Functions de push invocables por cualquiera, falta de cabeceras/CSP/HTTPS, ausencia de límites de subida y de peticiones, validación solo en cliente, ausencia de bitácora de seguridad y dependencias vulnerables.

**Estado:** el código quedó endurecido y verificado con 20 pruebas automatizadas. Faltan acciones manuales de rotación de claves y aplicación de la migración SQL (sección 4).

---

## 2. Hallazgos y estado

| # | Severidad | Hallazgo | Evidencia | Estado |
|---|---|---|---|---|
| 1 | **Crítica** | Contraseña de administrador en el código y visible en el login | `src/lib/session.tsx`, `src/app/login.tsx` | Corregido en código. **Rotar contraseña (4.1)** |
| 2 | **Crítica** | Sesión admin local sin JWT (`ecopillco.admin-session`) que abría el panel sin pasar por RLS | `src/lib/session.tsx` | Corregido |
| 3 | **Crítica** | Padrón con DNI, nombre, dirección y coordenadas dentro del bundle web | `src/constants/padron-general.ts`, `padron-coordinates.ts` | Corregido: archivos eliminados |
| 4 | **Crítica** | Cualquier cuenta autenticada leía todo `codigos_segregacion` | política `ecopillco_read_segregation_codes` | Corregido en migración SQL (4.3) |
| 5 | **Alta** | Se podía reclamar el DNI de otro vecino y leer su saldo/historial | `ecopillco_link_segregation_code` | Corregido en migración SQL (4.3) |
| 6 | **Alta** | Edge Functions de push sin autorización real (la clave anónima es un JWT válido) | `supabase/functions/*/index.ts` | Corregido |
| 7 | **Alta** | Política de Storage abierta en `supabase migration 5.sql` (subida anónima, cualquier tipo/tamaño) | `supabase migration 5.sql` | Corregido |
| 8 | **Alta** | Sin cabeceras de seguridad, CSP, HSTS ni bloqueo de archivos internos | `server.js`, `vercel.json`, `nixpacks.toml` | Corregido |
| 9 | **Media** | Sin límite de peticiones ni de reportes; spam y fuerza bruta | `server.js`, migración SQL | Corregido |
| 10 | **Media** | Subidas sin validar tipo real ni tamaño | `src/lib/*` | Corregido (cliente + Storage) |
| 11 | **Media** | Validación de formularios solo en cliente | migración SQL | Corregido en servidor |
| 12 | **Media** | Sin bitácora de actividad sospechosa | migración SQL + panel | Corregido |
| 13 | **Media** | `xlsx` con vulnerabilidades conocidas y paquetes sin uso | `package.json` | Corregido / mitigado |
| 14 | **Media** | Trazas de error visibles en producción | `src/lib/startup-guard.ts` | Corregido |
| 15 | **Baja** | `postMessage` del mapa con destino `*` | `src/lib/map-document.ts` | Corregido |
| 16 | **Baja** | Clave de Google Maps incrustada en el bundle | `src/lib/georeferencing.ts` | Corregido: OSM/proxy, sin clave |
| 17 | **Media** | Cualquier ciudadano autenticado podía leer todos los reportes de la comunidad (descripción, foto y ubicación) | política `ecopillco_read_reports` | Corregido en migración SQL (4.3) |
| 18 | **Informativa** | Contraseña histórica en 4 commits de Git | historial | **Requiere acción (4.2)** |
| 19 | **Informativa** | `.env` y claves de Google/Supabase nunca estuvieron versionadas | historial | Verificado |

---

## 3. Cambios aplicados

### 3.1 Autenticación y sesión
- Eliminadas `ADMIN_EMAIL`, `ADMIN_PASSWORD`, la sesión local `ADMIN_PROFILE`/`LOCAL_ADMIN_ID` y el respaldo en `AsyncStorage`.
- `signInAsAdmin` ahora **solo** acepta una cuenta real de Supabase con rol `administrativo`/`supervisor`, cierra la sesión de contraseña y exige el código OTP enviado al correo.
- El OTP ya no puede crear cuentas (`shouldCreateUser: false`).
- Se quitó el aviso que publicaba usuario y contraseña en el login.
- Cliente Supabase con **PKCE**, clave de almacenamiento propia y `X-Client-Info`.
- El panel y las rutas administrativas siguen protegidas por `Stack.Protected` y, sobre todo, por RLS.

### 3.2 Datos personales
- Eliminados `src/constants/padron-general.ts` (262 KB de DNI, nombres y domicilios) y `padron-coordinates.ts` (ubicación de cada casa).
- El padrón se obtiene ahora de `codigos_segregacion` con RLS; el bundle ya no contiene datos de vecinos.
- Se verificó el `dist` final: 0 coincidencias de nombres del padrón, 0 claves de API y 0 source maps.

### 3.3 Servidor (Express + Vercel + Nixpacks)
- Redirección a HTTPS (respetando `X-Forwarded-Proto`) y HSTS.
- Cabeceras: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP, `X-Permitted-Cross-Domain-Policies`.
- CORS restringido: solo mismo origen u `ALLOWED_ORIGINS`; la API rechaza orígenes desconocidos y nunca usa `*`.
- Límite de peticiones por IP (600/min configurable) y 240/min para teselas.
- Bloqueo de `.env`, `.git`, `*.sql`, `*.map`, `package.json`, `server.js`, `compile.txt`, `node_modules`, `src`, `supabase`, etc.
- Proxy de teselas `/api/map-tiles/:z/:x/:y` para que la clave de Google viva solo en el servidor.
- `nixpacks.toml` ahora ejecuta `node server.js` (antes `serve dist`, que saltaba todas las protecciones).
- `vercel.json` con las mismas cabeceras y `poweredByHeader: false`.

### 3.4 Supabase (migración `202612070005_security_hardening.sql`)
- `codigos_segregacion` legible solo por administración, supervisión y personal de campo.
- Vinculación de saldo: el DNI debe coincidir con `usuarios.dni`, no se puede saltar a otro código y hay máximo de 10 intentos/hora.
- Tabla `security_events` + trigger de auditoría de cambios de rol, estado, permisos y DNI.
- Validaciones de servidor: descripción 10–600 caracteres, coordenadas válidas, volumen acotado, peso ≥ 0.
- Límite de 10 reportes/minuto y 100/día por cuenta.
- Buckets de Storage con `file_size_limit = 5 MB` y solo imágenes JPEG/PNG/WebP/HEIC; subida/edición/borrado solo del propietario (o manager).
- Permisos mínimos en funciones internas.

### 3.5 Subidas de archivos
- Nuevo `src/lib/upload-guard.ts`: valida tamaño, MIME declarado y **firma binaria real** (JPEG/PNG/WebP/HEIC), y genera rutas seguras.
- Aplicado en reportes, evidencias de campo, incidencias, campañas, novedades, avisos y solicitudes de ayuda.

### 3.6 Edge Functions
- `notificar-aviso`, `notificar-alertas-geocerca` y `notificar-camion-cerca` exigen `Authorization: Bearer <service_role>` (el que ya envía el cron desde Vault) o `x-cron-secret`.
- Solo aceptan `POST`; antes aceptaban `GET`, lo que permitía dispararlas con una imagen o un enlace.

### 3.7 Dependencias
- `xlsx` actualizado a la versión oficial 0.20.3 (corrige prototype pollution y ReDoS). Solo se usa para **escribir** exportaciones, nunca para leer archivos de terceros. Se instala desde el tarball oficial de SheetJS (`cdn.sheetjs.com`); si tu CI bloquea ese dominio, el build fallará al instalar y habrá que permitirlo o volver a 0.18.5 asumiendo el aviso (el vector real requiere abrir un archivo malicioso, que esta app no hace).
- Eliminados `serve`, `@expo/ui`, `expo-glass-effect`, `react-native-maps`, `expo-symbols` y `expo-web-browser` (sin uso), junto con los componentes muertos `safe-map.tsx`, `collapsible.tsx` y `external-link.tsx`. Esto reduce el tamaño del APK y la superficie nativa.
- `npm audit fix` eliminó la vulnerabilidad crítica de `cross-spawn`.
- Quedan **3 avisos moderados** en `minimatch` dentro del toolchain de Expo (`@expo/fingerprint`). No se ejecutan en la app; la única corrección automática sería bajar a Expo 52 (cambio mayor) y se descartó.

### 3.8 Aclaraciones de arquitectura (puntos del checklist que no aplican igual)

- **Contraseñas con hash:** Supabase Auth almacena las contraseñas con bcrypt. Las funciones administrativas propias usan `pgcrypto` con `gen_salt('bf', 10)` (`ecopillco_bcrypt`). No hay contraseñas en texto plano.
- **Consultas parametrizadas:** el cliente usa el SDK de Supabase (PostgREST y RPC con parámetros tipados). No se concatena SQL en el navegador; el SQL de las migraciones es estático.
- **CSRF:** la app no usa cookies de sesión para autenticar, sino un JWT en la cabecera `Authorization`, que un sitio externo no puede leer ni adjuntar. Por eso el CSRF clásico no aplica. Aun así, las Edge Functions ahora son solo `POST` y exigen secreto, y el servidor Express no tiene endpoints que cambien estado.
- **Cookies de sesión:** no se emiten cookies. La sesión web vive en `localStorage`; el riesgo residual y su mitigación están en la sección 6.
- **Pagos y precios:** la app no procesa pagos ni cobros. Los “eco-puntos” son una vista calculada a partir de kilos y no se canjean todavía. Antes de habilitar canjes hay que calcular y validar el saldo en el servidor (ver 6.4).
- **Modo depuración:** el build web/nativo es de producción; los errores de arranque ya no muestran trazas al usuario y el servidor no expone trazas internas.

---

## 4. Acciones manuales obligatorias

### 4.1 Rotar la contraseña de administrador (URGENTE)
La contraseña `francie123#` está en el historial público de Git desde hace varias versiones. Cualquiera que haya clonado el repositorio la conoce.

1. En Supabase → Authentication → Users, cambia la contraseña de `francietuesta1@gmail.com` y de cualquier cuenta que reutilice esa clave.
2. Revoca sus sesiones (Sign out all sessions).
3. Activa 2FA por correo (ya se exige OTP en el panel) y revisa los últimos accesos.
4. Repite con `yespinoc@gmail.com` si alguna vez usó la misma contraseña.

### 4.2 Limpiar el historial de Git (recomendado)
La contraseña sigue en commits antiguos aunque el código ya no la tenga. Con `git filter-repo`:

```bash
# Instala git-filter-repo si hace falta: pip install git-filter-repo
git filter-repo --replace-text <(echo 'francie123#==>REDACTED')
git push --force --all
git push --force --tags
```

Advertencia: reescribe el historial y obliga a todos los colaboradores a volver a clonar. La rotación de la contraseña (4.1) es obligatoria incluso si no reescribes el historial.

### 4.3 Aplicar la migración SQL
La app ya envía menos datos, pero **RLS y los límites viven en la base de datos**. Sin esta migración, los hallazgos 4, 5, 9, 11 y 12 siguen abiertos en producción.

- Opción A: Supabase → SQL Editor → ejecutar `supabase/migrations/202612070005_security_hardening.sql`.
- Opción B: `supabase db push` con la CLI enlazada al proyecto.

Después revisa que no haya DNI duplicados en `usuarios` (la migración avisa con un `WARNING` si los hay).

### 4.4 Desplegar las Edge Functions
```bash
supabase functions deploy notificar-aviso
supabase functions deploy notificar-alertas-geocerca
supabase functions deploy notificar-camion-cerca
```
El cron ya envía `Authorization: Bearer <service_role>` desde Vault; no hay que cambiar los schedules.

### 4.5 Configurar Supabase Auth (caducidad de enlaces y recuperación)
En Supabase → Authentication → Settings / Email:

| Ajuste | Valor recomendado |
|---|---|
| `mailer_otp_exp` (caducidad de OTP y enlaces) | `900` segundos (15 min) o `3600` como máximo |
| `mailer_otp_length` | 6–8 dígitos |
| Confirmación de correo | Activada |
| Cambio de correo seguro | Activado |
| Caducidad del JWT | 3600 s o menos |
| Longitud mínima de contraseña | 10 caracteres + letras y números |
| Protección de contraseñas filtradas (HIBP) | Activada si el plan lo permite |
| Registro anónimo | Desactivado |
| `SITE_URL` | Solo `https://tu-dominio-produccion` |
| `ADDITIONAL_REDIRECT_URLS` | Solo dominios propios; nunca `*` |

Esto hace que los enlaces de recuperación caduquen y evita redirecciones abiertas.

### 4.6 Clave de Google Maps
La clave `AIzaSyB7XI...` estuvo incrustada en builds anteriores; considérala comprometida.

1. Google Cloud Console → APIs & Services → Credentials → rota/elimina esa clave.
2. Crea una clave nueva y restríngela por IP (para el proxy) o por referrer/app.
3. En el servidor define `GOOGLE_MAPS_API_KEY` (sin `EXPO_PUBLIC_`).
4. En el build define `EXPO_PUBLIC_MAP_TILES_PROXY_URL=https://tu-dominio/api/map-tiles/{z}/{x}/{y}`.
5. Sin proxy, la app usa OpenStreetMap y no necesita ninguna clave.

### 4.7 Claves de Supabase
- La clave `anon` es pública por diseño; no es un secreto y no hace falta rotarla si RLS está bien.
- **Sí rota el JWT secret y la service role** si alguna vez se compartieron, se subieron a un repositorio o aparecieron en logs. Rotar el JWT secret invalida todas las sesiones (es lo deseable tras un incidente).
- La `service_role` debe vivir solo en Supabase Vault (`ecopillco_service_role`) y en las variables del servidor, nunca en `.env` del cliente.

### 4.8 Plataforma de despliegue
- Si despliegas con **Nixpacks/Render/Railway**, ya se usa `node server.js`: aplican cabeceras, rate limit, bloqueo y proxy.
- Si despliegas en **Vercel estático**, `vercel.json` aplica cabeceras, pero el rate limit, el bloqueo de archivos y el proxy de teselas **no** se ejecutan (son de Express). Para tenerlos en Vercel hay que mover esa lógica a funciones `api/` o desplegar el servidor Node.
- Recompila el APK/AAB después de estos cambios: `allowBackup: false` y el nuevo bundle requieren build nativo.

---

## 5. Verificación realizada

| Prueba | Resultado |
|---|---|
| `npx tsc --noEmit` | Sin errores |
| `npx expo lint` | 0 errores (1 aviso previo en `kpi-card.tsx`) |
| `npx expo-doctor` | 20/20 comprobaciones OK |
| `npm test` | 20/20 pruebas OK (10 geo + 10 seguridad) |
| `npx expo export --platform web` | Build correcto |
| `npm audit` | 3 avisos moderados, solo en el toolchain de Expo; 0 críticos y 0 altos |
| Escaneo de `dist` | 0 contraseñas, 0 claves `AIza`, 0 nombres del padrón, 0 source maps |
| Cabeceras HTTP | CSP, HSTS, nosniff, DENY, Referrer-Policy verificadas |
| Rutas bloqueadas | `/.env`, `/.git/config`, `/package.json`, `/server.js`, `/compile.txt`, `/supabase/...`, `/src/...`, `/node_modules/...` → 404 |
| Traversal codificado | `/%2e%2e/package.json` → 400/404 |
| CORS | Mismo origen permitido; origen ajeno sin `Access-Control-Allow-Origin`; API ajena → 403 |
| Rate limit | 429 tras superar el máximo configurado |
| Proxy de teselas | 404 sin clave; no acepta coordenadas inválidas |
| Validación de subidas | PNG/JPEG reales aceptados; texto, PNG falso y >5 MB rechazados |
| Edge Functions | Guard de cron presente y método GET eliminado |
| Historial Git | `.env`, clave de Google y clave anon nunca versionadas; contraseña admin sí (4.2) |

Pruebas: `tests/security.test.mjs`. Para ejecutarlas: `npm run test:security`.

---

## 6. Riesgos residuales (documentados)

1. **Sesión en `localStorage` en web.** Con XSS un atacante podría robar el token. Se mitigó con CSP estricta, sin `dangerouslySetInnerHTML`, sin `eval` y escapando el contenido del mapa; la solución definitiva exige cookies `HttpOnly` con SSR o un BFF.
2. **DNI sin verificación de identidad.** El registro permite escribir un DNI; ahora se exige que coincida con el del perfil y no se puede cambiar el código ya vinculado, pero alguien podría crear una cuenta con el DNI de otra persona. Antes de habilitar canjes/premios, añade aprobación administrativa o verificación por teléfono/OTP.
3. **El personal de campo ve el padrón operativo.** Es necesario para validar al vecino en la calle. Ya no lo ve un ciudadano recién registrado ni un visitante anónimo.
4. **Eco-puntos calculados en el cliente.** Hoy no hay pagos ni canjes; si se habilitan, el saldo debe recalcularse y validarse en el servidor (RPC), nunca aceptar el valor del cliente.
5. **Buckets públicos de fotos.** Las evidencias son accesibles por URL. Si alguna es sensible, cambia a bucket privado + URLs firmadas.
6. **Rate limit en memoria.** Con varias instancias hay que moverlo a Redis.
7. **Vercel estático** no ejecuta el servidor Express (ver 4.8).
8. **3 avisos moderados de `minimatch`** en el toolchain de Expo; no afectan al runtime.
9. **Documentos e imágenes del repositorio.** `docs/informe/`, `docs/reporte-2026-12/` y `store/play-store/screenshots/` contienen capturas y PDFs que podrían mostrar nombres, DNIs o direcciones reales. El repositorio es público: si esas imágenes incluyen datos personales, retíralas del repositorio o hazlo privado. No se sirven desde la web (el servidor bloquea `/docs`), pero sí están en GitHub.

---

## 7. Archivos tocados

- Autenticación: `src/lib/session.tsx`, `src/app/login.tsx`, `src/lib/supabase.ts`, `src/components/ui/user-manager.tsx`, `src/app/admin-dashboard.tsx`.
- Datos: `src/lib/segregation.ts`, `src/lib/citizen-balance.ts`, eliminados `src/constants/padron-*.ts`.
- Subidas: `src/lib/upload-guard.ts`, `reports.ts`, `field-records.ts`, `incidents.ts`, `campaigns.ts`, `news.ts`, `notifications.ts`, `support-requests.ts`, `src/app/alert-residuos.tsx`.
- Mapa: `src/lib/georeferencing.ts`, `src/lib/map-document.ts`, `src/lib/map-scene.ts`.
- Servidor: `server.js`, `vercel.json`, `nixpacks.toml`, `app.json`, `.env.example`.
- Base de datos: `supabase/migrations/202612070005_security_hardening.sql`, `supabase migration 5.sql`.
- Edge Functions: `supabase/functions/notificar-*/index.ts`.
- Pruebas: `tests/security.test.mjs`, `package.json`.

---

## 8. Checklist de despliegue

- [ ] Rotar la contraseña de administrador y cerrar sus sesiones (4.1).
- [ ] Aplicar `202612070005_security_hardening.sql` en Supabase (4.3).
- [ ] Desplegar las tres Edge Functions (4.4).
- [ ] Configurar caducidad de OTP/enlaces, longitud de contraseña y `SITE_URL` (4.5).
- [ ] Rotar la clave de Google y configurar el proxy o dejar OpenStreetMap (4.6).
- [ ] Revisar si hay que rotar JWT secret/service role (4.7).
- [ ] Recompilar y publicar el APK/AAB y el build web.
- [ ] Opcional: limpiar el historial de Git y forzar push (4.2).
- [ ] Verificar en producción: `curl -I https://tu-dominio/` (HSTS/CSP) y `curl -I https://tu-dominio/.env` (404).

# Cómo resolver el rechazo de Google Play

**Infracción:** Política de afirmaciones engañosas — *"Falta el enlace a la fuente de información gubernamental"*.
**Fecha límite indicada:** 30 de noviembre de 2026 (la app quedó no disponible).

Google no pide reescribir la app. Pide **dos cosas juntas**:

1. Un **documento** que demuestre que la app está asociada a la entidad pública o que tienes autorización para prestar servicios públicos.
2. **Enlaces funcionales a la fuente oficial** dentro de la app y en la ficha de Play.

> Importante: no existe la opción de "declararte gubernamental" desde Play Console. La declaración sin documento empeora el caso y puede suspender la cuenta de desarrollador. La carta va en la **apelación**; el enlace va en la **ficha**.

> **Ruta elegida en este proyecto: app independiente.** En esta ruta **no se adjunta carta**. Se corrige la ficha con el descargo y los enlaces, y se apela con el texto de la sección "Apelación para la ruta independiente". La carta del Paso 1 solo se usa si la municipalidad autoriza por escrito y decides presentarte como app reconocida.

---

## Apelación para la ruta independiente

Úsala si publicas EcoPillco como app independiente (sin afirmar relación oficial). No necesitas la carta.

```
Estimado equipo de Google Play:

Somos [nombre/empresa], desarrolladores de EcoPillco (paquete com.ecopillco.app).

Hemos corregido el problema señalado en la Política de afirmaciones engañosas:

1. La descripción de la ficha ya no afirma que la app sea oficial ni que
   represente a la Municipalidad Distrital de Pillco Marca. Incluye un descargo
   visible que indica que EcoPillco es una aplicación independiente.
2. La descripción incluye las fuentes oficiales del Estado peruano:
   - https://www.gob.pe/munipillcomarca
   - https://munipillcomarca.gob.pe
3. La aplicación no afirma en ninguna pantalla ser oficial ni estar afiliada a la
   municipalidad; se corrigieron los textos internos que podían sugerirlo.

La aplicación ofrece información de consulta y reporte sobre el servicio de
residuos del distrito, basada en datos públicos, sin atribuirse carácter oficial.

Adjuntamos capturas de la ficha actualizada y de las pantallas principales de la app.

Atentamente,
[nombre]
[correo de la cuenta de desarrollador]
```

Si además consigues la carta, usa el texto de "Paso 3" más abajo y adjúntala.

---

## Si eres un proveedor externo, no la municipalidad

Es el caso más común y Google lo contempla. La política habla de apps *"asociadas a un organismo público"* o que *"tienen autorización para facilitar servicios públicos"*; no exige que el desarrollador sea la entidad.

- **No** necesitas comprar ni crear un dominio `.gob.pe`. Ese dominio es del Estado peruano y solo lo administra la entidad.
- **Sí** necesitas enlazar el dominio oficial que ya existe: `https://www.gob.pe/munipillcomarca` y `https://munipillcomarca.gob.pe`.
- Tu empresa aparece como **desarrolladora/proveedora** y la municipalidad como **entidad usuaria**.
- La carta debe decir expresamente que la municipalidad **autoriza a tu empresa** a publicar la app.

Redacción correcta:

```
EcoPillco es desarrollada y mantenida por [tu empresa o nombre] para la
Municipalidad Distrital de Pillco Marca. La información oficial del distrito
se publica en https://www.gob.pe/munipillcomarca.
```

Redacción incorrecta (no la uses):

```
EcoPillco es la aplicación oficial del Estado peruano.   ← sin documento, suspensión
```

---

## Paso 1 — Consigue el documento correcto

> Una sola carta sirve para **Google Play y App Store**. No pidas dos documentos: el modelo ya nombra a Google LLC y a Apple Inc. y autoriza la publicación en ambas tiendas.

Sirve cualquiera de estos, **firmado y con sello** de la Municipalidad Distrital de Pillco Marca:

- Contrato de desarrollo o de prestación de servicios (con la cláusula donde se autoriza la publicación de la app).
- Resolución de alcaldía o decreto de alcaldía que apruebe el uso de la plataforma.
- Carta de autorización simple, en hoja membretada, firmada por el alcalde o el gerente municipal.

La carta debe decir, como mínimo:

- Nombre de la entidad y RUC.
- Que la Municipalidad Distrital de Pillco Marca **autoriza** a [tu nombre / tu empresa / tu RUC] a publicar y operar la aplicación **EcoPillco** en Google Play.
- Que la app brinda información y servicios del área de limpieza pública y residuos sólidos del distrito.
- Vigencia y cargo de quien firma.
- Fecha, firma y sello.

Si el documento es de una gestión anterior, agrega una constancia de vigencia o una carta del área usuaria (Gerencia de Servicios Públicos).

---

## Paso 2 — Actualiza la app y la ficha **antes** de apelar

Google revisa el estado actual. Si apelas sin haber cambiado nada, rechaza otra vez.

En el repositorio ya quedó implementado:

- Pantalla pública **Fuentes oficiales** (`src/app/official-sources.tsx`) con enlaces a:
  - `https://www.gob.pe/munipillcomarca` (ficha oficial en la Plataforma del Estado Peruano)
  - `https://munipillcomarca.gob.pe` (portal de la municipalidad)
  - MINAM, SINIA, OEFA y Datos Abiertos.
- Enlace visible en el menú del ciudadano, en "Mi perfil", en la política de privacidad y en la pantalla de acceso.

Para publicar:

```bash
npx expo lint
npx tsc --noEmit
eas build --platform android --profile production
```

Sube el AAB nuevo a Play Console (aunque el release quede en revisión) y publica la ficha con `store/play-store/descripcion.md`.

La descripción **debe** incluir los enlaces escritos completos (`https://...`). Play no permite enlaces en la descripción breve, solo en la completa.

---

## Paso 3 — Envía la apelación

En el mismo issue: **Estado según las políticas → Enviar una apelación**.

Adjunta:

- El documento del Paso 1 (PDF).
- Captura o PDF del enlace oficial funcionando (`https://www.gob.pe/munipillcomarca`).
- Captura de la nueva ficha de Play mostrando los enlaces.
- Captura de la pantalla "Fuentes oficiales" de la app.

Texto sugerido:

```
Estimado equipo de Google Play:

Somos [nombre/empresa], desarrolladores de EcoPillco (paquete com.ecopillco.app).

La aplicación es el canal digital del servicio de residuos sólidos del distrito de
Pillco Marca (Pillcomarca), provincia de Huánuco, Perú, y se publica con autorización
expresa de la Municipalidad Distrital de Pillco Marca, según el documento adjunto
[contrato / resolución / carta de autorización].

Hemos corregido el problema señalado:

1. La descripción de la ficha ahora incluye los enlaces a las fuentes oficiales del
   Estado peruano:
   - https://www.gob.pe/munipillcomarca
   - https://munipillcomarca.gob.pe
2. La app incorpora la pantalla pública "Fuentes oficiales", accesible sin iniciar
   sesión, con los mismos enlaces y con la aclaración de que no reemplaza los canales
   oficiales de la municipalidad.
3. La información mostrada (cronograma, rutas, avisos, obras y campañas) proviene de
   la municipalidad y puede contrastarse en dichos enlaces.

Adjuntamos el documento de autorización, capturas de la ficha actualizada y de la
pantalla de fuentes oficiales.

Quedamos atentos a cualquier documento adicional que necesiten.

Atentamente,
[nombre]
[correo de la cuenta de desarrollador]
[telefono]
```

---

## Paso 4 — Después de la aprobación

- Vuelve a habilitar el release en producción.
- Si cambias de gestor municipal, renueva la carta: Google puede volver a auditar.
- No elimines la pantalla "Fuentes oficiales" ni los enlaces de la ficha.

---

## Errores que hay que evitar

| Error | Consecuencia |
|---|---|
| Poner "app oficial del Estado" sin documento | Suspensión de la cuenta de desarrollador |
| Enlazar `gob.pe` genérico sin la ficha de la municipalidad | Google lo considera insuficiente |
| Enlace roto o que redirige a un dominio sin `.gob.pe` | Se rechaza igual |
| Poner los enlaces solo en la app y no en la ficha | Se rechaza igual (piden la descripción) |
| Crear una app nueva con otro paquete | Pierdes instalaciones y no resuelve la infracción |
| Apelar sin publicar la corrección | Rechazo automático |

---

## Datos verificados

| Enlace | Estado |
|---|---|
| `https://www.gob.pe/munipillcomarca` | 200 · "Municipalidad Distrital de Pillco Marca - MDPM - Plataforma del Estado Peruano" |
| `https://munipillcomarca.gob.pe` | 200 · "Municipalidad Distrital de Pillco Marca" |
| `https://www.gob.pe/minam` | 200 |
| `https://sinia.minam.gob.pe` | 200 |
| `https://www.gob.pe/oefa` | 200 |
| `https://www.datosabiertos.gob.pe` | 200 |

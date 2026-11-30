# Capturas para Google Play — EcoPillco

Capturas reales de la app (interfaz del portal ciudadano), tomadas desde la versión web con los mismos componentes que la app Android. **No se creó ningún usuario** en Supabase: se usaron los datos de demostración de la propia app.

## Archivos

| Archivo | Sección de la app | Orden sugerido |
|---|---|---|
| `screenshots/01-inicio.png` | Inicio: llegada del camión y rutas | 1 |
| `screenshots/02-mapa-en-vivo.png` | Mapa en vivo con el camión y la ruta | 2 |
| `screenshots/03-cronograma.png` | Cronograma distrital por zona y día | 3 |
| `screenshots/04-mi-domicilio.png` | Mi domicilio y reportes | 4 |
| `screenshots/05-beneficios.png` | Beneficios y eco-puntos | 5 |
| `screenshots/06-novedades.png` | Novedades y campañas | 6 |
| `screenshots/07-obras.png` | Obras municipales | 7 |
| `screenshots/08-tutoriales.png` | Tutoriales de reciclaje | 8 |
| `screenshots/alternativa-servicios.png` | Hub de servicios (opcional) | — |
| `screenshots/alternativa-guia.png` | Guía rápida de bienvenida (opcional) | — |
| `grafico-de-funciones-1024x500.png` | Gráfico de funciones (obligatorio) | — |

## Especificaciones

- Capturas: **1080 × 1920 px** (9:16), PNG, sin marcos de dispositivo. Google Play acepta de 2 a 8 por tipo de dispositivo.
- Gráfico de funciones: **1024 × 500 px**, PNG, sin transparencia.

## Dónde subirlas

1. Google Play Console → tu app → **Presencia en la tienda**.
2. **Capturas de pantalla** → *Teléfono* → subir las 8 en orden.
3. **Gráfico de funciones** → subir `grafico-de-funciones-1024x500.png`.

## Notas

- **Actualización 30/11/2026:** la app pasó a marca independiente (sin afirmar relación oficial con la municipalidad). El gráfico de funciones ya fue corregido y ya no dice "Municipalidad".
- **Capturas desactualizadas:** `06-novedades.png`, `07-obras.png` y `alternativa-servicios.png` todavía muestran textos antiguos ("MUNICIPALIDAD DE PILLCOMARCA", "Obras municipales", "Tu municipalidad, a un toque"). Hay que volver a tomarlas con la versión nueva antes de subirlas a Play.
- El usuario que aparece es ficticio ("María Quispe"); los datos de rutas, avisos y obras provienen de la información de demostración del proyecto.
- Las etiquetas **"Simulado"** y el aviso **"Modo de pruebas · GPS simulado"** ya se eliminaron del código de la app.
- En las capturas el círculo decorativo de la cabecera se ve azul; en el código actual sigue en naranja al 45 % sobre azul, que se percibe gris. Conviene aplicar el cambio de `src/components/ui/app-ui.tsx` (línea 233, `UI.accent` → `UI.primaryBright`).
- Aún quedan textos de prueba en el panel interno y en los mapas (por ejemplo "Geocerca de prueba" y "· demo"); no aparecen en estas capturas.

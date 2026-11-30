# Módulo 1 — Flota en vivo, geocercas y alertas automáticas

Esta implementación cubre las tres piezas que **no dependen de la API de un
rastreador GPS externo**:

1. **Tiempo real:** el panel y la app reciben las posiciones sin recargar.
2. **Geocerca en backend:** el servidor evalúa el polígono o corredor de la ruta.
3. **Alerta automática:** si el camión sale de la geocerca, se crea una alerta.

La fuente de la posición sigue siendo la simulación actual. Cuando llegue el GPS
real, solo se cambia quién escribe en `posiciones_flota`; el resto del flujo ya
queda funcionando.

## 1. Aplicar la migración

En el **SQL Editor** de Supabase, ejecutar en orden:

```
supabase/migrations/202611290002_realtime_geofence_alerts.sql
supabase/migrations/202611290003_supervisor_dispatch_points.sql
supabase/migrations/202611290004_phone_gps_columns.sql
```

La migración 002 es idempotente y:

- crea `geocercas_rutas` con el corredor de las seis rutas;
- agrega `fuente`, `fuera_geocerca`, `distancia_ruta_m`, `desviacion_desde` y
  `geocerca_id` a `posiciones_flota`;
- crea `alertas_geocerca`;
- instala el trigger que evalúa cada posición;
- publica `posiciones_flota` y `alertas_geocerca` en Supabase Realtime;
- permite que los ciudadanos autenticados lean la posición pública del camión.

## 2. Cómo funciona

```
Celular del conductor / simulación
        ↓
posiciones_flota  (latitud, longitud, fuente, …)
        ↓ trigger BEFORE INSERT/UPDATE
geocercas_rutas  →  ¿está dentro?
        ↓
fuera_geocerca = true  →  alertas_geocerca
        ↓ Supabase Realtime
Panel administrativo / app del ciudadano
```

### Fuente de la posición

- `fuente = 'simulacion'`: la simulación actual publica cada 5 segundos. El
  panel publica la flota de demostración completa; el conductor publica solo su
  ruta asignada.
- `fuente = 'celular'`: cuando se conecte el GPS del celular del conductor.
- `fuente = 'rastreador'`: cuando la municipalidad entregue la API del proveedor
  del GPS del vehículo.

El backend no distingue la fuente: evalúa cualquier fila de `posiciones_flota`.

### Geocerca

`geocercas_rutas` acepta dos formatos:

- `poligono`: GeoJSON Polygon, con prioridad si existe.
- `linea`: GeoJSON LineString + `buffer_m` (por defecto 120 m). Se usa como
  corredor de la ruta cuando no hay polígono.

Cuando el administrador dibuja o modifica un recorrido en **Programación**, la
app actualiza automáticamente `linea` con el trazo guardado.

### Alerta

El trigger `ecopillco_evaluar_geocerca`:

- marca `fuera_geocerca = true` y guarda la distancia;
- crea **una sola** alerta abierta por ruta;
- actualiza la última posición de la alerta mientras el camión siga fuera;
- marca la alerta como `resuelta` cuando el camión vuelve al corredor.

## 3. Interfaz

- **Panel administrativo → Monitoreo:** muestra el estado “en vivo” o
  “simulación local” y la sección **Alertas de geocerca**.
- **Mapa del ciudadano y del conductor:** usan la posición en vivo si existe y
  vuelven a la simulación local si no hay datos.
- **Botón “Marcar atendida”:** cierra la alerta desde el panel. Si el camión
  sigue fuera, no se vuelve a abrir hasta que regrese y salga otra vez.

## 4. Variables de entorno

| Variable | Valor por defecto | Uso |
|---|---|---|
| `EXPO_PUBLIC_FLEET_LIVE` | `on` | `off` desactiva la publicación de posiciones. |
| `EXPO_PUBLIC_TRUCK_ALERTS` | `local` | No cambia con esta implementación; sigue controlando el aviso “camión a 5 minutos”. |

## 5. Cómo probarlo

1. Aplicar la migración.
2. Iniciar sesión con una cuenta administrativa real de Supabase.
3. Abrir **Panel municipal → Monitoreo**.
4. Esperar unos segundos: debe aparecer **“6 unidad(es) en vivo”**.
5. Pulsar **“Probar desviación de EP-01”**.
6. En la siguiente publicación (máximo 10 s) debe aparecer una **Alerta de
   geocerca** con la distancia del desvío.
7. Pulsar **“Marcar atendida”** o esperar a que el camión vuelva a la ruta.

Si no aparece nada:

- revisar que la migración se haya ejecutado sin errores;
- revisar que la cuenta tenga rol `administrativo` o `conductor`;
- revisar que `EXPO_PUBLIC_FLEET_LIVE` no esté en `off`;
- en Supabase, confirmar que `posiciones_flota` tiene filas y que Realtime está
  habilitado para esa tabla.

## 6. GPS del celular del conductor

Ya está implementado en `src/lib/driver-gps.tsx`:

- Se activa desde **Mi recorrido → Enviar mi ubicación real**.
- Lee el GPS cada 5–10 segundos con `expo-location`.
- Publica en `posiciones_flota` con `fuente = 'celular'`, precisión, velocidad y rumbo.
- Mientras está activo, la simulación deja de publicar para esa ruta.

Limitación: es lectura en primer plano. Si la app se cierra o el sistema suspende
el proceso, el envío se detiene.

## 7. GPS del vehículo

Queda pendiente de la API del proveedor del rastreador. Cuando llegue, se publica
en `posiciones_flota` con `fuente = 'rastreador'`. La geocerca, el tiempo real y
las alertas ya están resueltos para esa fuente.

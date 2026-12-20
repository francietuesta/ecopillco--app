import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Edge Function · avisos del camión: 15, 10 y 5 minutos y llegada.
 *
 * Se ejecuta cada minuto (ver supabase/schedules/camion-cerca.sql). Lee la
 * última posición de cada camión y el domicilio de cada vecino, calcula la ETA
 * y envía las cuatro push por Expo Push Service con sonido. La entrega la hace
 * FCM/APNs, así que llegan aunque la app del vecino esté bloqueada o cerrada.
 *
 * Secretos: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase.
 * Opcional: EXPO_ACCESS_TOKEN si se activó la seguridad de push en Expo.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';

const CHANNEL_ID = 'camion-cerca';
const SOUND = 'notification.wav';
const SPEED_MPS = 20_000 / 3600; // 20 km/h, igual que la simulación de la app
const POSITION_MAX_AGE_MS = 10 * 60 * 1000;
const ALERT_COOLDOWN_MINUTES = 30;
const MAX_DISTANCE_METERS = 6_000;
const ARRIVED_DISTANCE_METERS = 300;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type StageId =
  | '15min' | '10min' | '5min' | 'llegada' | 'calificar_1min' | 'calificar_5min';
type Stage = { id: StageId; minutes: number; maxEtaSeconds: number };

const RATING_FOLLOWUPS = [
  { id: 'calificar_1min' as const, delayMs: 60_000, reminderMinutes: 1 },
  { id: 'calificar_5min' as const, delayMs: 5 * 60_000, reminderMinutes: 5 },
];

/** Ordenados de menor a mayor ETA para elegir la etapa más cercana. */
const STAGES: Stage[] = [
  { id: '5min', minutes: 5, maxEtaSeconds: 5 * 60 },
  { id: '10min', minutes: 10, maxEtaSeconds: 10 * 60 },
  { id: '15min', minutes: 15, maxEtaSeconds: 15 * 60 },
];

function pickStage(distanceMeters: number, etaSeconds: number): Stage | null {
  if (distanceMeters <= ARRIVED_DISTANCE_METERS) {
    return { id: 'llegada', minutes: 0, maxEtaSeconds: 0 };
  }
  return STAGES.find((stage) => etaSeconds <= stage.maxEtaSeconds) ?? null;
}

const ROUTE_NAMES: Record<string, string> = {
  'ruta-1': 'RUTA I', 'ruta-2': 'RUTA II', 'ruta-3': 'RUTA III',
  'ruta-4': 'RUTA IV', 'ruta-5': 'RUTA V', 'ruta-6': 'RUTA VI',
};

type HomeRow = {
  usuario_id: string;
  etiqueta: string;
  latitud: number;
  longitud: number;
  ruta_id: string;
};

type PositionRow = {
  ruta_id: string;
  vehiculo: string;
  latitud: number;
  longitud: number;
  estado: string;
  actualizado_en: string;
};

type TokenRow = { token: string; usuario_id: string };

type AlertRow = {
  usuario_id: string;
  ruta_id: string;
  etapa: string | null;
  distancia_m: number | null;
  enviada_en: string;
};

type PushMessage = {
  to: string;
  title: string;
  body: string;
  sound: string;
  channelId: string;
  priority: 'high';
  ttl: number;
  data: Record<string, unknown>;
};

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
}

async function sendToExpo(messages: PushMessage[]): Promise<{
  sent: number;
  invalidTokens: string[];
  errors: string[];
}> {
  let sent = 0;
  const invalidTokens: string[] = [];
  const errors: string[] = [];

  for (const batch of chunk(messages, 100)) {
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
          ...(EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch),
      });
      const payload = await response.json().catch(() => null) as {
        data?: { status?: string; details?: { error?: string } }[];
        errors?: { message?: string }[];
      } | null;

      if (!response.ok) {
        errors.push(`Expo HTTP ${response.status}`);
        continue;
      }
      if (payload?.errors?.length) {
        errors.push(...payload.errors.map((item) => item.message ?? 'Error de Expo'));
      }
      const tickets = payload?.data ?? [];
      tickets.forEach((ticket, index) => {
        if (ticket.status === 'ok') {
          sent += 1;
        } else if (ticket.details?.error === 'DeviceNotRegistered') {
          const token = batch[index]?.to;
          if (token) invalidTokens.push(token);
        }
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'No se pudo llamar a Expo Push');
    }
  }

  return { sent, invalidTokens, errors };
}

/**
 * Solo el cron interno puede disparar el envío. La clave anónima de Supabase
 * también es un JWT válido, así que `verify_jwt` no basta: se exige la service
 * role key (guardada en Vault) o un secreto de cron explícito.
 */
function isCronRequest(req: Request): boolean {
  if (!SERVICE_ROLE_KEY) return false;
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  if (token && token === SERVICE_ROLE_KEY) return true;
  const secret = Deno.env.get('ECOPILLCO_CRON_SECRET') ?? '';
  return Boolean(secret) && req.headers.get('x-cron-secret') === secret;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return Response.json({ ok: false, error: 'Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY' }, { status: 500 });
  }
  if (!isCronRequest(req)) {
    return Response.json({ ok: false, error: 'No autorizado' }, { status: 401 });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const { data: homes, error: homesError } = await supabase
    .from('ubicaciones_hogar')
    .select('usuario_id, etiqueta, latitud, longitud, ruta_id')
    .limit(5_000);
  if (homesError) {
    return Response.json({ ok: false, error: `ubicaciones_hogar: ${homesError.message}` }, { status: 500 });
  }

  const since = new Date(Date.now() - POSITION_MAX_AGE_MS).toISOString();
  const { data: positions, error: positionsError } = await supabase
    .from('posiciones_flota')
    .select('ruta_id, vehiculo, latitud, longitud, estado, actualizado_en')
    .in('estado', ['en_curso', 'completada'])
    .gt('actualizado_en', since)
    .limit(200);
  if (positionsError) {
    return Response.json({ ok: false, error: `posiciones_flota: ${positionsError.message}` }, { status: 500 });
  }

  const { data: tokens, error: tokensError } = await supabase
    .from('push_tokens')
    .select('token, usuario_id')
    .eq('activo', true)
    .limit(10_000);
  if (tokensError) {
    return Response.json({ ok: false, error: `push_tokens: ${tokensError.message}` }, { status: 500 });
  }

  const alertSince = new Date(Date.now() - ALERT_COOLDOWN_MINUTES * 60 * 1000).toISOString();
  const { data: recentAlerts } = await supabase
    .from('alertas_camion')
    .select('usuario_id, ruta_id, etapa, distancia_m, enviada_en')
    .gt('enviada_en', alertSince)
    .order('enviada_en', { ascending: false })
    .limit(10_000);

  const homeRows = (homes ?? []) as HomeRow[];
  const positionRows = (positions ?? []) as PositionRow[];
  const tokenRows = (tokens ?? []) as TokenRow[];
  const alertRows = (recentAlerts ?? []) as AlertRow[];

  if (!homeRows.length || !tokenRows.length) {
    return Response.json({
      ok: true,
      sent: 0,
      reason: 'Sin domicilios o tokens registrados.',
      homes: homeRows.length,
      positions: positionRows.length,
      tokens: tokenRows.length,
    });
  }

  const positionsByRoute = new Map(positionRows.map((row) => [row.ruta_id, row]));
  const tokensByUser = new Map<string, string[]>();
  for (const row of tokenRows) {
    const current = tokensByUser.get(row.usuario_id) ?? [];
    current.push(row.token);
    tokensByUser.set(row.usuario_id, current);
  }
  const alreadyAlerted = new Set(
    alertRows.map((row) => `${row.usuario_id}:${row.ruta_id}:${row.etapa || '5min'}`),
  );
  const lastAlertByHomeRoute = new Map<string, AlertRow>();
  const arrivalByHomeRoute = new Map<string, AlertRow>();
  const arrivalByUser = new Map<string, AlertRow>();
  for (const row of alertRows) {
    const key = `${row.usuario_id}:${row.ruta_id}`;
    if (!lastAlertByHomeRoute.has(key)) lastAlertByHomeRoute.set(key, row);
    if (row.etapa === 'llegada') {
      if (!arrivalByHomeRoute.has(key)) arrivalByHomeRoute.set(key, row);
      if (!arrivalByUser.has(row.usuario_id)) arrivalByUser.set(row.usuario_id, row);
    }
  }

  const alertsToRecord: {
    usuario_id: string; ruta_id: string; etapa: StageId; distancia_m: number; eta_segundos: number;
  }[] = [];
  const messages: PushMessage[] = [];

  for (const home of homeRows) {
    const tokensForUser = tokensByUser.get(home.usuario_id) ?? [];
    if (!tokensForUser.length) continue;

    // Si el domicilio tiene ruta asignada, solo su camión puede avisar. Si no,
    // se elige la unidad activa más cercana.
    const candidates = home.ruta_id && positionsByRoute.has(home.ruta_id)
      ? [positionsByRoute.get(home.ruta_id)!]
      : positionRows;

    let nearest: PositionRow | null = null;
    let nearestMeters = Number.POSITIVE_INFINITY;
    for (const position of candidates) {
      const distance = haversineMeters(home.latitud, home.longitud, position.latitud, position.longitud);
      if (distance < nearestMeters) {
        nearest = position;
        nearestMeters = distance;
      }
    }
    if (!nearest || nearestMeters > MAX_DISTANCE_METERS) continue;

    const etaSeconds = Math.round(nearestMeters / SPEED_MPS);
    let stage = pickStage(nearestMeters, etaSeconds);
    if (!stage) {
      // Si el camión ya avisó que venía y ahora se aleja del domicilio, significa
      // que pasó por el punto: se envía la push de llegada aunque el cron no haya
      // alcanzado a muestrear el radio exacto de llegada.
      const last = lastAlertByHomeRoute.get(`${home.usuario_id}:${nearest.ruta_id}`);
      const lastDistance = Number(last?.distancia_m ?? Number.NaN);
      const lastStage = last?.etapa || '';
      if (last && lastStage !== 'llegada' && !lastStage.startsWith('calificar')
        && Number.isFinite(lastDistance)
        && nearestMeters > lastDistance + 100 && nearestMeters <= 2_500) {
        stage = { id: 'llegada', minutes: 0, maxEtaSeconds: 0 };
      } else {
        continue;
      }
    }
    const alertKey = `${home.usuario_id}:${nearest.ruta_id}:${stage.id}`;
    if (alreadyAlerted.has(alertKey)) continue;
    alreadyAlerted.add(alertKey);

    const routeName = ROUTE_NAMES[nearest.ruta_id] ?? nearest.ruta_id.toUpperCase();
    const truck = nearest.vehiculo || 'la unidad de recolección';
    const isArrival = stage.id === 'llegada';

    alertsToRecord.push({
      usuario_id: home.usuario_id,
      ruta_id: nearest.ruta_id,
      etapa: stage.id,
      distancia_m: Math.round(nearestMeters * 100) / 100,
      eta_segundos: etaSeconds,
    });

    for (const token of tokensForUser) {
      messages.push({
        to: token,
        title: isArrival
          ? '🚛 ¡El camión llegó a tu casa!'
          : `🚛 El camión está a ${stage.minutes} min de tu casa`,
        body: isArrival
          ? `${routeName} · ${truck} está en ${home.etiqueta}. Cuéntanos cómo fue el servicio.`
          : `${routeName} · ${truck} se acerca a ${home.etiqueta}. Ten tus residuos listos.`,
        sound: SOUND,
        channelId: CHANNEL_ID,
        priority: 'high',
        ttl: isArrival ? 1800 : 900,
        data: {
          url: isArrival ? '/rating' : '/citizen-live-map',
          tipo: isArrival ? 'camion_llegada' : 'camion_proximidad',
          etapa: stage.id,
          ruta_id: nearest.ruta_id,
          eta_minutos: stage.minutes,
        },
      });
    }
  }

  // «¿Cómo fue la recolección?» 1 y 5 minutos después de que el camión pasó.
  const now = Date.now();
  for (const home of homeRows) {
    const tokensForUser = tokensByUser.get(home.usuario_id) ?? [];
    if (!tokensForUser.length) continue;
    const arrival = arrivalByHomeRoute.get(`${home.usuario_id}:${home.ruta_id}`)
      ?? arrivalByUser.get(home.usuario_id);
    if (!arrival) continue;
    const arrivedAt = Date.parse(arrival.enviada_en);
    if (!Number.isFinite(arrivedAt)) continue;
    const routeName = ROUTE_NAMES[arrival.ruta_id] ?? (arrival.ruta_id || home.ruta_id).toUpperCase();

    for (const followup of RATING_FOLLOWUPS) {
      if (now - arrivedAt < followup.delayMs) continue;
      const alertKey = `${home.usuario_id}:${arrival.ruta_id}:${followup.id}`;
      if (alreadyAlerted.has(alertKey)) continue;
      alreadyAlerted.add(alertKey);
      alertsToRecord.push({
        usuario_id: home.usuario_id,
        ruta_id: arrival.ruta_id,
        etapa: followup.id,
        distancia_m: arrival.distancia_m ?? 0,
        eta_segundos: 0,
      });
      for (const token of tokensForUser) {
        messages.push({
          to: token,
          title: '¿Cómo fue la recolección?',
          body: followup.reminderMinutes === 1
            ? `${routeName} · Tu camión ya pasó por ${home.etiqueta}. Califica el servicio.`
            : `${routeName} · Tu camión pasó por ${home.etiqueta}. Aún puedes calificar el servicio.`,
          sound: SOUND,
          channelId: CHANNEL_ID,
          priority: 'high',
          ttl: 3600,
          data: {
            url: '/rating',
            tipo: 'calificar_recoleccion',
            etapa: followup.id,
            ruta_id: arrival.ruta_id,
            recordatorio_minutos: followup.reminderMinutes,
            abrir_calificacion: true,
          },
        });
      }
    }
  }

  if (!messages.length) {
    return Response.json({ ok: true, sent: 0, reason: 'Ningún camión está en rango de aviso o ya se avisó esta etapa.' });
  }

  // Se registra antes de enviar para que dos ejecuciones simultáneas no dupliquen.
  if (alertsToRecord.length) {
    const { error } = await supabase.from('alertas_camion').insert(alertsToRecord);
    if (error) {
      return Response.json({ ok: false, error: `alertas_camion: ${error.message}` }, { status: 500 });
    }
  }

  const result = await sendToExpo(messages);
  if (result.invalidTokens.length) {
    await supabase
      .from('push_tokens')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .in('token', result.invalidTokens);
  }

  return Response.json({
    ok: result.errors.length === 0,
    sent: result.sent,
    recipients: alertsToRecord.length,
    messages: messages.length,
    invalidTokens: result.invalidTokens.length,
    errors: result.errors,
  });
});

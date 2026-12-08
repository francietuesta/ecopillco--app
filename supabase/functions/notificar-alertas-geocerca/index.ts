import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Push al supervisor cuando el backend detecta un desvío de geocerca.
 *
 * Se ejecuta cada minuto. Busca alertas abiertas sin `notificado_en`, resuelve
 * los tokens de administradores y supervisores y envía la notificación por Expo
 * Push Service. La alerta ya aparece en el panel por Realtime; esta función
 * agrega el aviso al teléfono aunque el panel esté cerrado.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

const ROUTE_NAMES: Record<string, string> = {
  'ruta-1': 'RUTA I', 'ruta-2': 'RUTA II', 'ruta-3': 'RUTA III',
  'ruta-4': 'RUTA IV', 'ruta-5': 'RUTA V', 'ruta-6': 'RUTA VI',
};

type AlertRow = {
  id: string;
  ruta_id: string;
  vehiculo: string;
  conductor_nombre: string;
  distancia_ruta_m: number | null;
  detectada_en: string;
};

type TokenRow = { token: string; usuario_id: string };
type UserRow = { id: string; rol: string; activo: boolean };

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size));
  return groups;
}

async function sendToExpo(messages: Record<string, unknown>[]): Promise<{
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
      if (payload?.errors?.length) errors.push(...payload.errors.map((item) => item.message ?? 'Error de Expo'));
      (payload?.data ?? []).forEach((ticket, index) => {
        if (ticket.status === 'ok') sent += 1;
        else if (ticket.details?.error === 'DeviceNotRegistered') {
          const token = (batch[index] as { to?: string })?.to;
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

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  const { data: alerts, error: alertsError } = await supabase
    .from('alertas_geocerca')
    .select('id, ruta_id, vehiculo, conductor_nombre, distancia_ruta_m, detectada_en')
    .eq('estado', 'abierta')
    .is('notificado_en', null)
    .order('detectada_en', { ascending: true })
    .limit(20);
  if (alertsError) {
    return Response.json({ ok: false, error: `alertas_geocerca: ${alertsError.message}` }, { status: 500 });
  }
  const pending = (alerts ?? []) as AlertRow[];
  if (!pending.length) return Response.json({ ok: true, sent: 0, reason: 'Sin alertas pendientes.' });

  const [tokenResult, userResult] = await Promise.all([
    supabase.from('push_tokens').select('token, usuario_id').eq('activo', true).limit(10_000),
    supabase.from('usuarios').select('id, rol, activo').limit(10_000),
  ]);
  if (tokenResult.error || userResult.error) {
    return Response.json({
      ok: false,
      error: `tokens/usuarios: ${tokenResult.error?.message ?? userResult.error?.message ?? 'error desconocido'}`,
    }, { status: 500 });
  }

  const managers = new Set(
    ((userResult.data ?? []) as UserRow[])
      .filter((user) => user.activo !== false && ['administrativo', 'supervisor'].includes(user.rol?.trim().toLowerCase()))
      .map((user) => user.id),
  );
  const tokens = ((tokenResult.data ?? []) as TokenRow[])
    .filter((row) => managers.has(row.usuario_id))
    .map((row) => row.token);

  const messages: Record<string, unknown>[] = [];
  for (const alert of pending) {
    const routeName = ROUTE_NAMES[alert.ruta_id] ?? alert.ruta_id.toUpperCase();
    const distance = alert.distancia_ruta_m !== null ? ` a ${Math.round(alert.distancia_ruta_m)} m` : '';
    for (const token of tokens) {
      messages.push({
        to: token,
        title: `⚠ Desvío de ${routeName}`,
        body: `${alert.vehiculo || 'Unidad'}${distance} del corredor. ${alert.conductor_nombre || 'Conductor'}.`,
        sound: 'default',
        priority: 'high',
        ttl: 600,
        data: {
          url: '/admin-dashboard',
          tipo: 'alerta_geocerca',
          alerta_id: alert.id,
          ruta_id: alert.ruta_id,
        },
      });
    }
  }

  const result = messages.length
    ? await sendToExpo(messages)
    : { sent: 0, invalidTokens: [], errors: [] };

  await supabase
    .from('alertas_geocerca')
    .update({ notificado_en: new Date().toISOString() })
    .in('id', pending.map((alert) => alert.id));

  if (result.invalidTokens.length) {
    await supabase
      .from('push_tokens')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .in('token', result.invalidTokens);
  }

  return Response.json({
    ok: result.errors.length === 0,
    alerts: pending.length,
    messages: messages.length,
    sent: result.sent,
    invalidTokens: result.invalidTokens.length,
    errors: result.errors,
  });
});

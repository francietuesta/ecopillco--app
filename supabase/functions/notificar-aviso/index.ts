import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Avisos masivos por push.
 *
 * Se ejecuta cada minuto. Busca filas de `notificaciones` sin
 * `push_enviado_en`, resuelve los tokens de la audiencia y envía la push por
 * Expo Push Service. En la app, el aviso sigue apareciendo en la bandeja y como
 * banner; esto solo agrega la notificación del sistema operativo.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type NoticeRow = {
  id: string;
  titulo: string;
  contenido: string;
  tipo: string;
  para: string;
  sector: string | null;
  banner: boolean;
  usuario_id: string | null;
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

  const { data: notices, error: noticesError } = await supabase
    .from('notificaciones')
    .select('id, titulo, contenido, tipo, para, sector, banner, usuario_id')
    .is('push_enviado_en', null)
    .order('created_at', { ascending: true })
    .limit(20);
  if (noticesError) {
    return Response.json({ ok: false, error: `notificaciones: ${noticesError.message}` }, { status: 500 });
  }
  const pending = (notices ?? []) as NoticeRow[];
  if (!pending.length) return Response.json({ ok: true, sent: 0, reason: 'Sin avisos pendientes.' });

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

  const users = new Map<string, UserRow>(((userResult.data ?? []) as UserRow[]).map((user) => [user.id, user]));
  const tokensByUser = new Map<string, string[]>();
  for (const row of (tokenResult.data ?? []) as TokenRow[]) {
    const current = tokensByUser.get(row.usuario_id) ?? [];
    current.push(row.token);
    tokensByUser.set(row.usuario_id, current);
  }

  const messages: Record<string, unknown>[] = [];
  const marked: string[] = [];

  for (const notice of pending) {
    marked.push(notice.id);
    const targetRoles = notice.para === 'conductor' || notice.para === 'personal'
      ? ['conductor']
      : notice.para === 'ciudadano'
        ? ['ciudadano']
        : notice.para === 'zona'
          ? ['ciudadano']
          : ['ciudadano', 'conductor'];

    const recipientIds = notice.usuario_id
      ? [notice.usuario_id]
      : Array.from(tokensByUser.keys());

    for (const userId of recipientIds) {
      const tokens = tokensByUser.get(userId);
      if (!tokens?.length) continue;
      const user = users.get(userId);
      if (!user || user.activo === false) continue;
      if (!notice.usuario_id && !targetRoles.includes(user.rol?.trim().toLowerCase())) continue;
      for (const token of tokens) {
        messages.push({
          to: token,
          title: notice.titulo,
          body: notice.contenido.slice(0, 180),
          sound: 'default',
          priority: 'high',
          ttl: 3600,
          data: {
            url: '/notifications',
            tipo: 'aviso',
            aviso_id: notice.id,
            banner: notice.banner,
          },
        });
      }
    }
  }

  const result = messages.length
    ? await sendToExpo(messages)
    : { sent: 0, invalidTokens: [], errors: [] };

  if (marked.length) {
    await supabase
      .from('notificaciones')
      .update({ push_enviado_en: new Date().toISOString() })
      .in('id', marked);
  }

  if (result.invalidTokens.length) {
    await supabase
      .from('push_tokens')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .in('token', result.invalidTokens);
  }

  return Response.json({
    ok: result.errors.length === 0,
    notices: marked.length,
    messages: messages.length,
    sent: result.sent,
    invalidTokens: result.invalidTokens.length,
    errors: result.errors,
  });
});

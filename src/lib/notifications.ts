import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { localImageDataUrl } from '@/lib/image-fallback';
import { extensionForMime, safeUploadName, validateImageBlob } from '@/lib/upload-guard';

/* ---------------------------------------------------------------------------
 * Módulo 7 · Avisos masivos y notificaciones.
 *
 * Módulo compartido por la app móvil y el panel administrativo. Consulta la
 * tabla `notificaciones`; si todavía no existe aplica avisos de demostración
 * para que la bandeja nunca quede vacía.
 * ------------------------------------------------------------------------- */

export type NoticeAudience = 'todos' | 'zona' | 'ciudadano' | 'conductor' | 'personal';
export type NoticeType = 'horario' | 'alerta' | 'campaña' | 'mantenimiento' | 'otro';
/** Pantalla de la app del ciudadano donde se muestra el aviso como banner. */
export type NoticeBannerLocation = 'inicio' | 'cronograma' | 'novedades' | 'beneficios' | 'servicios';

export type AppNotification = {
  id: string;
  titulo: string;
  contenido: string;
  tipo: string;
  para: NoticeAudience;
  sector: string | null;
  fecha_enviado: string | null;
  leido: boolean;
  created_at: string;
  /** El aviso también se muestra como banner en la app del ciudadano. */
  banner: boolean;
  banner_ubicacion: NoticeBannerLocation | null;
  /** URL pública de la imagen adjunta al aviso (opcional). */
  imagen_url: string | null;
  /** Destinatario directo; null significa aviso general. */
  usuario_id?: string | null;
};

export type NoticeRole = 'ciudadano' | 'conductor' | 'supervisor' | 'administrativo';

export const NOTICE_TYPES: { id: NoticeType; label: string; icon: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'red' }[] = [
  { id: 'horario', label: 'Horario', icon: '🕐', tone: 'blue' },
  { id: 'alerta', label: 'Alerta', icon: '⚠️', tone: 'red' },
  { id: 'campaña', label: 'Campaña', icon: '📢', tone: 'green' },
  { id: 'mantenimiento', label: 'Mantenimiento', icon: '🔧', tone: 'amber' },
  { id: 'otro', label: 'Otro', icon: 'ℹ️', tone: 'gray' },
];

export const NOTICE_AUDIENCES: { id: NoticeAudience; label: string; detail: string }[] = [
  { id: 'todos', label: 'Todos', detail: 'El aviso llega a la app de los ciudadanos y a la de los conductores.' },
  { id: 'ciudadano', label: 'Ciudadanos', detail: 'Solo los vecinos lo ven en su bandeja de avisos.' },
  { id: 'conductor', label: 'Conductores', detail: 'Solo los conductores y cuadrillas lo reciben en su jornada.' },
  { id: 'zona', label: 'Zona / sector', detail: 'Solo lo ven los vecinos del sector que indiques.' },
];

export const NOTICE_BANNER_LOCATIONS: {
  id: NoticeBannerLocation;
  label: string;
  detail: string;
}[] = [
  { id: 'inicio', label: 'Inicio', detail: 'Franja discreta al inicio de la pantalla principal del ciudadano.' },
  { id: 'cronograma', label: 'Cronograma', detail: 'Aparece arriba del cronograma distrital, antes de los filtros.' },
  { id: 'novedades', label: 'Novedades', detail: 'Aparece al inicio de la sección de novedades del distrito.' },
  { id: 'beneficios', label: 'Beneficios', detail: 'Aparece al inicio de la sección de beneficios y comercios aliados.' },
  { id: 'servicios', label: 'Servicios', detail: 'Aparece al inicio del portal de servicios del ciudadano.' },
];

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'demo-notice-1',
    titulo: 'Cambio de horario por feriado',
    contenido: 'El servicio de recolección selectiva del viernes se adelantará a las 14:00. No dejes tus residuos en la vía después de las 14:30.',
    tipo: 'horario', para: 'todos', sector: null, leido: false,
    fecha_enviado: '2026-11-18T08:00:00-05:00', created_at: '2026-11-18T08:00:00-05:00',
    banner: false, banner_ubicacion: null, imagen_url: null,
  },
  {
    id: 'demo-notice-2',
    titulo: 'Vía bloqueada por caída de árbol',
    contenido: 'El sector 3 de Pillcomarca presenta una caída de árbol sobre la vía principal. Evita la zona y reporta cualquier acumulación de residuos.',
    tipo: 'alerta', para: 'todos', sector: null, leido: false,
    fecha_enviado: '2026-11-17T17:20:00-05:00', created_at: '2026-11-17T17:20:00-05:00',
    banner: false, banner_ubicacion: null, imagen_url: null,
  },
  {
    id: 'demo-notice-3',
    titulo: 'Campaña «Plástico Cero»',
    contenido: 'Únete a la campaña semanal de reducción de plásticos de un solo uso. Lleva tus envases reutilizables al centro de acopio más cercano.',
    tipo: 'campaña', para: 'todos', sector: null, leido: true,
    fecha_enviado: '2026-11-16T10:00:00-05:00', created_at: '2026-11-16T10:00:00-05:00',
    banner: false, banner_ubicacion: null, imagen_url: null,
  },
  {
    id: 'demo-notice-4',
    titulo: 'Mantenimiento de contenedores',
    contenido: 'Los contenedores de segregación del Sector 2 serán vaciados el sábado por la mañana. El servicio se reanuda con normalidad el lunes.',
    tipo: 'mantenimiento', para: 'zona', sector: 'Sector 2', leido: false,
    fecha_enviado: '2026-11-15T09:30:00-05:00', created_at: '2026-11-15T09:30:00-05:00',
    banner: false, banner_ubicacion: null, imagen_url: null,
  },
  {
    id: 'demo-notice-5',
    titulo: 'Punto de encuentro de la cuadrilla',
    contenido: 'La cuadrilla de segregación inicia la jornada en la losa deportiva de Cayhuayna a las 06:30. Lleva la balanza calibrada.',
    tipo: 'otro', para: 'conductor', sector: null, leido: false,
    fecha_enviado: '2026-11-14T19:00:00-05:00', created_at: '2026-11-14T19:00:00-05:00',
    banner: false, banner_ubicacion: null, imagen_url: null,
  },
];

export function noticeTypeMeta(tipo: string) {
  return NOTICE_TYPES.find((item) => item.id === tipo) ?? NOTICE_TYPES[NOTICE_TYPES.length - 1];
}

export function noticeAudienceLabel(notification: AppNotification) {
  if (notification.para === 'zona') return notification.sector ? `Zona / sector · ${notification.sector}` : 'Zona / sector';
  if (notification.para === 'conductor' || notification.para === 'personal') return 'Conductores';
  if (notification.para === 'ciudadano') return 'Ciudadanos';
  return 'Todos (ciudadanos y conductores)';
}

export function formatNoticeDate(value?: string | null) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

/** Avisos visibles para cada rol: cada bandeja recibe solo lo dirigido a ella. */
export function visibleForRole(role: NoticeRole, list: AppNotification[]) {
  if (role === 'administrativo' || role === 'supervisor') return list;
  if (role === 'conductor') {
    return list.filter((item) => item.para === 'conductor' || item.para === 'personal' || item.para === 'todos');
  }
  return list.filter((item) => item.para === 'todos' || item.para === 'zona' || item.para === 'ciudadano');
}

export function bannerLocationLabel(value?: string | null) {
  return NOTICE_BANNER_LOCATIONS.find((item) => item.id === value)?.label ?? 'Inicio';
}

function normalizeBannerLocation(value: unknown): NoticeBannerLocation | null {
  return NOTICE_BANNER_LOCATIONS.some((item) => item.id === value) ? value as NoticeBannerLocation : null;
}

/** Normaliza una fila de Supabase (columnas opcionales incluidas). */
export function normalizeNotification(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id),
    titulo: String(row.titulo || 'Aviso'),
    contenido: String(row.contenido || ''),
    tipo: String(row.tipo || 'otro'),
    para: (row.para === 'personal' ? 'conductor' : row.para || 'todos') as NoticeAudience,
    sector: row.sector ? String(row.sector) : null,
    fecha_enviado: typeof row.fecha_enviado === 'string'
      ? row.fecha_enviado
      : typeof row.created_at === 'string' ? row.created_at : null,
    leido: row.leido === true,
    created_at: String(row.created_at || new Date().toISOString()),
    banner: row.banner === true,
    banner_ubicacion: normalizeBannerLocation(row.banner_ubicacion),
    imagen_url: typeof row.imagen_url === 'string' && row.imagen_url.trim() ? row.imagen_url : null,
    usuario_id: typeof row.usuario_id === 'string' ? row.usuario_id : null,
  };
}

const NOTICE_BUCKET = 'avisos';

/**
 * Sube la imagen adjunta al aviso al bucket público `avisos`. Si el bucket o
 * las políticas administrativas aún no están desplegados, la guarda como data
 * URL dentro del propio aviso para que se vea en todos los dispositivos.
 */
export async function uploadNoticeImage(uri: string, userId?: string | null): Promise<string | null> {
  if (/^https?:\/\//i.test(uri) || /^data:image\//i.test(uri)) return uri;
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    const mime = await validateImageBlob(blob, 'La imagen del aviso');
    const path = safeUploadName(userId || 'admin', extensionForMime(mime));
    const bucket = supabase.storage.from(NOTICE_BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: mime, upsert: false });
    if (!error) return bucket.getPublicUrl(path).data.publicUrl;
  } catch {
    // Se intenta el respaldo embebido.
  }
  return localImageDataUrl(uri);
}

/**
 * Aviso más reciente marcado como banner para una pantalla del ciudadano.
 * No interfiere con la interfaz: quien lo usa lo inserta como un bloque más
 * del contenido y, si no hay banner o falta la migración, no renderiza nada.
 */
export async function fetchBannerNotice(location: NoticeBannerLocation): Promise<AppNotification | null> {
  try {
    const { data, error } = await supabase
      .from('notificaciones')
      .select('*')
      .eq('banner', true)
      .eq('banner_ubicacion', location)
      .in('para', ['todos', 'zona', 'ciudadano'])
      .order('fecha_enviado', { ascending: false })
      .limit(1);
    if (error || !data?.length) return null;
    return normalizeNotification(data[0] as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Carga los avisos del rol. Sin tabla o sin red, usa avisos de demostración. */
export function useNotifications(role: NoticeRole) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let query = supabase.from('notificaciones').select('*').order('created_at', { ascending: false });
        if (role !== 'administrativo' && role !== 'supervisor') {
          query = query.in('para', role === 'conductor'
            ? ['todos', 'conductor', 'personal']
            : ['todos', 'zona', 'ciudadano']);
          if (role === 'conductor') {
            const { data: auth } = await supabase.auth.getUser();
            const userId = auth.user?.id;
            if (userId) {
              query = query.or(`usuario_id.is.null,usuario_id.eq.${userId}`);
            }
          }
        }
        const { data, error } = await query;
        if (error) throw error;
        if (!active) return;
        setNotifications((data || []).map((n) => normalizeNotification(n as Record<string, unknown>)));
        setDemo(false);
      } catch {
        if (!active) return;
        setNotifications(visibleForRole(role, DEMO_NOTIFICATIONS));
        setDemo(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [role, version]);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((current) => current.map((item) => item.id === id ? { ...item, leido: true } : item));
    await supabase.from('notificaciones').update({ leido: true }).eq('id', id).then(() => undefined, () => undefined);
  }, []);

  const addLocal = useCallback((notification: AppNotification) => {
    setNotifications((current) => [notification, ...current]);
  }, []);

  /**
   * Elimina un aviso de la bandeja y, si Supabase está disponible, también de la
   * tabla `notificaciones`. Devuelve false si no se pudo borrar en el servidor
   * (en ese caso el aviso vuelve a la bandeja).
   */
  const remove = useCallback(async (id: string): Promise<boolean> => {
    const removed = notifications.find((item) => item.id === id);
    setNotifications((current) => current.filter((item) => item.id !== id));
    if (demo) return true;
    try {
      const { error } = await supabase.from('notificaciones').delete().eq('id', id);
      if (error) throw error;
      return true;
    } catch {
      if (removed) setNotifications((current) => [removed, ...current]);
      return false;
    }
  }, [demo, notifications]);

  const refresh = useCallback(() => {
    setLoading(true);
    setVersion((value) => value + 1);
  }, []);

  return {
    notifications, loading, demo, markAsRead, addLocal, remove, refresh,
    unreadCount: notifications.filter((item) => !item.leido).length,
  };
}

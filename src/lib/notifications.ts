import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/* ---------------------------------------------------------------------------
 * Módulo 7 · Avisos masivos y notificaciones.
 *
 * Módulo compartido por la app móvil y el panel administrativo. Consulta la
 * tabla `notificaciones`; si todavía no existe aplica avisos de demostración
 * para que la bandeja nunca quede vacía.
 * ------------------------------------------------------------------------- */

export type NoticeAudience = 'todos' | 'zona' | 'personal' | 'ciudadano';
export type NoticeType = 'horario' | 'alerta' | 'campaña' | 'mantenimiento' | 'otro';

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
};

export type NoticeRole = 'ciudadano' | 'conductor' | 'administrativo';

export const NOTICE_TYPES: { id: NoticeType; label: string; icon: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'red' }[] = [
  { id: 'horario', label: 'Horario', icon: '🕐', tone: 'blue' },
  { id: 'alerta', label: 'Alerta', icon: '⚠️', tone: 'red' },
  { id: 'campaña', label: 'Campaña', icon: '📢', tone: 'green' },
  { id: 'mantenimiento', label: 'Mantenimiento', icon: '🔧', tone: 'amber' },
  { id: 'otro', label: 'Otro', icon: 'ℹ️', tone: 'gray' },
];

export const NOTICE_AUDIENCES: { id: NoticeAudience; label: string; detail: string }[] = [
  { id: 'todos', label: 'Todos los vecinos', detail: 'El aviso aparece en la app de todos los ciudadanos.' },
  { id: 'zona', label: 'Zona / sector', detail: 'Solo lo ven los vecinos del sector que indiques.' },
  { id: 'personal', label: 'Personal operativo', detail: 'Conductores y cuadrillas reciben el aviso en su jornada.' },
];

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'demo-notice-1',
    titulo: 'Cambio de horario por feriado',
    contenido: 'El servicio de recolección selectiva del viernes se adelantará a las 14:00. No dejes tus residuos en la vía después de las 14:30.',
    tipo: 'horario', para: 'todos', sector: null, leido: false,
    fecha_enviado: '2026-11-18T08:00:00-05:00', created_at: '2026-11-18T08:00:00-05:00',
  },
  {
    id: 'demo-notice-2',
    titulo: 'Vía bloqueada por caída de árbol',
    contenido: 'El sector 3 de Pillcomarca presenta una caída de árbol sobre la vía principal. Evita la zona y reporta cualquier acumulación de residuos.',
    tipo: 'alerta', para: 'todos', sector: null, leido: false,
    fecha_enviado: '2026-11-17T17:20:00-05:00', created_at: '2026-11-17T17:20:00-05:00',
  },
  {
    id: 'demo-notice-3',
    titulo: 'Campaña «Plástico Cero»',
    contenido: 'Únete a la campaña semanal de reducción de plásticos de un solo uso. Lleva tus envases reutilizables al centro de acopio más cercano.',
    tipo: 'campaña', para: 'todos', sector: null, leido: true,
    fecha_enviado: '2026-11-16T10:00:00-05:00', created_at: '2026-11-16T10:00:00-05:00',
  },
  {
    id: 'demo-notice-4',
    titulo: 'Mantenimiento de contenedores',
    contenido: 'Los contenedores de reciclaje del Sector 2 serán vaciados el sábado por la mañana. El servicio se reanuda con normalidad el lunes.',
    tipo: 'mantenimiento', para: 'zona', sector: 'Sector 2', leido: false,
    fecha_enviado: '2026-11-15T09:30:00-05:00', created_at: '2026-11-15T09:30:00-05:00',
  },
  {
    id: 'demo-notice-5',
    titulo: 'Punto de encuentro de la cuadrilla',
    contenido: 'La cuadrilla de reciclaje inicia la jornada en la losa deportiva de Cayhuayna a las 06:30. Lleva la balanza calibrada.',
    tipo: 'otro', para: 'personal', sector: null, leido: false,
    fecha_enviado: '2026-11-14T19:00:00-05:00', created_at: '2026-11-14T19:00:00-05:00',
  },
];

export function noticeTypeMeta(tipo: string) {
  return NOTICE_TYPES.find((item) => item.id === tipo) ?? NOTICE_TYPES[NOTICE_TYPES.length - 1];
}

export function noticeAudienceLabel(notification: AppNotification) {
  if (notification.para === 'zona') return notification.sector ? `Zona / sector · ${notification.sector}` : 'Zona / sector';
  if (notification.para === 'personal') return 'Personal operativo y conductores';
  if (notification.para === 'ciudadano') return 'Ciudadano específico';
  return 'Todos los vecinos';
}

export function formatNoticeDate(value?: string | null) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

/** Avisos visibles para cada rol: el personal recibe los operativos y generales. */
export function visibleForRole(role: NoticeRole, list: AppNotification[]) {
  if (role === 'administrativo') return list;
  if (role === 'conductor') return list.filter((item) => item.para === 'personal' || item.para === 'todos');
  return list.filter((item) => item.para !== 'personal');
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
        if (role !== 'administrativo') {
          query = query.in('para', role === 'conductor' ? ['todos', 'personal'] : ['todos', 'zona', 'ciudadano']);
        }
        const { data, error } = await query;
        if (error) throw error;
        if (!active) return;
        setNotifications((data || []).map((n) => ({
          id: String(n.id),
          titulo: String(n.titulo || 'Aviso'),
          contenido: String(n.contenido || ''),
          tipo: String(n.tipo || 'otro'),
          para: (n.para || 'todos') as NoticeAudience,
          sector: n.sector ? String(n.sector) : null,
          fecha_enviado: n.fecha_enviado || n.created_at || null,
          leido: n.leido === true,
          created_at: String(n.created_at || new Date().toISOString()),
        })));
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

  const refresh = useCallback(() => {
    setLoading(true);
    setVersion((value) => value + 1);
  }, []);

  return {
    notifications, loading, demo, markAsRead, addLocal, refresh,
    unreadCount: notifications.filter((item) => !item.leido).length,
  };
}

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, AppScreen, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle,
} from '@/components/ui/app-ui';
import { supabase } from '@/lib/supabase';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';

/* ---------------------------------------------------------------------------
 * Módulo 7 · Centro de Notificaciones y Avisos Masivos.
 *
 * El panel administrativo redacta avisos para todos los vecinos, para una zona
 * o sector, o para el personal operativo. Ciudadanos y conductores ven la
 * bandeja correspondiente. Si la tabla `notificaciones` todavía no existe en
 * Supabase se muestran avisos de demostración y el envío queda guardado en esta
 * pantalla, para que el módulo nunca aparezca vacío.
 * ------------------------------------------------------------------------- */

type Audience = 'todos' | 'zona' | 'personal' | 'ciudadano';
type NoticeType = 'horario' | 'alerta' | 'campaña' | 'mantenimiento' | 'otro';

type Notification = {
  id: string;
  titulo: string;
  contenido: string;
  tipo: string;
  para: Audience;
  sector: string | null;
  fecha_enviado: string | null;
  leido: boolean;
  created_at: string;
};

const TYPES: { id: NoticeType; label: string; icon: string; tone: 'green' | 'blue' | 'amber' | 'gray' | 'red' }[] = [
  { id: 'horario', label: 'Horario', icon: '🕐', tone: 'blue' },
  { id: 'alerta', label: 'Alerta', icon: '⚠️', tone: 'red' },
  { id: 'campaña', label: 'Campaña', icon: '📢', tone: 'green' },
  { id: 'mantenimiento', label: 'Mantenimiento', icon: '🔧', tone: 'amber' },
  { id: 'otro', label: 'Otro', icon: 'ℹ️', tone: 'gray' },
];

const AUDIENCES: { id: Audience; label: string; detail: string }[] = [
  { id: 'todos', label: 'Todos los vecinos', detail: 'El aviso aparece en la app de todos los ciudadanos.' },
  { id: 'zona', label: 'Zona / sector', detail: 'Solo lo ven los vecinos del sector que indiques.' },
  { id: 'personal', label: 'Personal operativo', detail: 'Conductores y cuadrillas reciben el aviso en su jornada.' },
];

const DEMO_NOTIFICATIONS: Notification[] = [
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

function typeMeta(tipo: string) {
  return TYPES.find((item) => item.id === tipo) ?? TYPES[TYPES.length - 1];
}

function audienceLabel(notification: Notification) {
  if (notification.para === 'zona') return notification.sector ? `Zona / sector · ${notification.sector}` : 'Zona / sector';
  if (notification.para === 'personal') return 'Personal operativo y conductores';
  if (notification.para === 'ciudadano') return 'Ciudadano específico';
  return 'Todos los vecinos';
}

function formatDate(value?: string | null) {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

/** Carga los avisos del rol. Sin tabla o sin red, usa avisos de demostración. */
function useNotifications(role: 'ciudadano' | 'conductor' | 'administrativo') {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let query = supabase.from('notificaciones').select('*').order('created_at', { ascending: false });
        if (role !== 'administrativo') query = query.in('para', role === 'conductor' ? ['todos', 'personal'] : ['todos', 'zona', 'ciudadano']);
        const { data, error } = await query;
        if (error) throw error;
        if (!active) return;
        setNotifications((data || []).map((n) => ({
          id: String(n.id),
          titulo: String(n.titulo || 'Aviso'),
          contenido: String(n.contenido || ''),
          tipo: String(n.tipo || 'otro'),
          para: (n.para || 'todos') as Audience,
          sector: n.sector ? String(n.sector) : null,
          fecha_enviado: n.fecha_enviado || n.created_at || null,
          leido: n.leido === true,
          created_at: String(n.created_at || new Date().toISOString()),
        })));
        setDemo(false);
      } catch {
        if (!active) return;
        const visible = DEMO_NOTIFICATIONS.filter((item) => (
          role === 'administrativo'
            ? true
            : role === 'conductor'
              ? item.para === 'personal' || item.para === 'todos'
              : item.para !== 'personal'
        ));
        setNotifications(visible);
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

  const addLocal = useCallback((notification: Notification) => {
    setNotifications((current) => [notification, ...current]);
  }, []);

  return {
    notifications, loading, demo, markAsRead, addLocal,
    unreadCount: notifications.filter((item) => !item.leido).length,
    refresh: () => { setLoading(true); setVersion((value) => value + 1); },
  };
}

function NoticeCard({ notification, onRead }: { notification: Notification; onRead: () => void }) {
  const meta = typeMeta(notification.tipo);
  return <Card style={styles.noticeCard}>
    <View style={styles.noticeHead}>
      <View style={[styles.noticeIcon, { backgroundColor: `${UI.tint}` }]}>
        <Text style={styles.noticeEmoji}>{meta.icon}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={styles.noticeTitle}>{notification.titulo}</Text>
        <Text type="small" themeColor="textSecondary">{audienceLabel(notification)}</Text>
      </View>
      <View style={styles.noticeTags}>
        <Badge tone={meta.tone}>{meta.label}</Badge>
        {notification.leido ? <Badge tone="gray">Leído</Badge> : <Badge tone="amber" dot>Nuevo</Badge>}
      </View>
    </View>
    <Text type="small" themeColor="textSecondary" style={styles.noticeBody}>{notification.contenido}</Text>
    <View style={styles.noticeFoot}>
      <Text type="small" themeColor="textSecondary">{formatDate(notification.fecha_enviado || notification.created_at)}</Text>
      {notification.leido ? null : <AppButton compact variant="secondary" title="Marcar leído" onPress={onRead} />}
    </View>
  </Card>;
}

function InboxScreen({ role, emptyIcon }: { role: 'ciudadano' | 'conductor'; emptyIcon: string }) {
  const { notifications, loading, demo, markAsRead, unreadCount, refresh } = useNotifications(role);

  return <AppScreen title="Notificaciones" subtitle="Pillcomarca · EcoPillco" back={false}>
    <View style={styles.topRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text type="subtitle">{role === 'conductor' ? 'Avisos operativos' : 'Avisos del distrito'}</Text>
        <Text type="small" themeColor="textSecondary">
          {role === 'conductor'
            ? 'Mensajes del equipo administrativo para tu jornada de recolección.'
            : 'Horarios, alertas y campañas que envía la Municipalidad de Pillcomarca.'}
        </Text>
      </View>
      <Badge tone={unreadCount ? 'amber' : 'gray'} dot={unreadCount > 0}>{unreadCount ? `${unreadCount} sin leer` : 'Todo leído'}</Badge>
    </View>

    {demo ? <Notice>Avisos de demostración: la tabla notificaciones aún no existe en Supabase. Aplica la migración del Módulo 7 para recibir los avisos reales.</Notice> : null}

    {loading ? <ActivityIndicator color={UI.primary} />
      : notifications.length ? notifications.map((item) => <NoticeCard key={item.id} notification={item}
        onRead={() => void markAsRead(item.id)} />)
        : <EmptyState icon={emptyIcon} title="Sin notificaciones" description="Cuando el distrito envíe un aviso aparecerá en esta bandeja." />}

    <AppButton secondary title="Actualizar avisos" loading={loading} onPress={refresh} />
  </AppScreen>;
}

export function CitizenNotificationsScreen() {
  return <InboxScreen role="ciudadano" emptyIcon="📬" />;
}

export function CollectorNotificationsScreen() {
  return <InboxScreen role="conductor" emptyIcon="🚛" />;
}

export function AdminNotificationsScreen() {
  const [titulo, setTitulo] = useState('');
  const [contenido, setContenido] = useState('');
  const [tipo, setTipo] = useState<NoticeType>('horario');
  const [para, setPara] = useState<Audience>('todos');
  const [sector, setSector] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const { notifications, loading, demo, markAsRead, addLocal, unreadCount, refresh } = useNotifications('administrativo');

  const send = async () => {
    setFeedback(''); setFeedbackError('');
    if (titulo.trim().length < 5) { setFeedbackError('El título debe tener al menos 5 caracteres.'); return; }
    if (contenido.trim().length < 10) { setFeedbackError('El contenido debe tener al menos 10 caracteres.'); return; }
    if (para === 'zona' && !sector.trim()) { setFeedbackError('Indica el sector o zona al que va dirigido el aviso.'); return; }

    const now = new Date().toISOString();
    const optimistic: Notification = {
      id: `local-${Date.now()}`,
      titulo: titulo.trim(),
      contenido: contenido.trim(),
      tipo,
      para,
      sector: para === 'zona' ? sector.trim() : null,
      fecha_enviado: now,
      leido: false,
      created_at: now,
    };

    setSending(true);
    const { error } = await supabase.from('notificaciones').insert({
      titulo: optimistic.titulo,
      contenido: optimistic.contenido,
      tipo,
      para,
      sector: optimistic.sector,
      leido: false,
      fecha_enviado: now,
      created_at: now,
      updated_at: now,
    });
    setSending(false);
    addLocal(optimistic);
    setTitulo(''); setContenido(''); setSector('');
    setFeedback(error
      ? 'El aviso quedó en esta bandeja, pero no se pudo guardar en Supabase. Aplica la migración del Módulo 7 para enviarlo a todos los dispositivos.'
      : 'Aviso enviado a los destinatarios seleccionados.');
    setFeedbackError('');
  };

  return <AppScreen title="Avisos masivos" subtitle="Pillcomarca · EcoPillco" back={false}>
    <View style={styles.topRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text type="subtitle">Centro de avisos</Text>
        <Text type="small" themeColor="textSecondary">
          Redacta un mensaje y elige quién lo recibe. Llega a la bandeja de la app de cada destinatario.
        </Text>
      </View>
      <Badge tone={unreadCount ? 'amber' : 'gray'} dot={unreadCount > 0}>{`${notifications.length} aviso(s)`}</Badge>
    </View>

    {feedback ? <Notice success={!feedback.includes('no se pudo')}>{feedback}</Notice> : null}
    {feedbackError ? <Notice error>{feedbackError}</Notice> : null}

    <SectionTitle>Redactar aviso</SectionTitle>

    <View style={styles.formGroup}>
      <Field label="Título del aviso" icon="✏️" placeholder="Ej. Cambio de horario de recolección"
        value={titulo} onChangeText={setTitulo} maxLength={200} />
    </View>

    <View style={styles.formGroup}>
      <Field label="Contenido" multiline placeholder="Explica el aviso con claridad para los vecinos…"
        value={contenido} onChangeText={setContenido} maxLength={2000} />
    </View>

    <View style={styles.formGroup}>
      <Text type="smallBold" style={styles.formLabel}>Tipo de aviso</Text>
      <Chips values={TYPES.map((item) => item.label)} value={typeMeta(tipo).label}
        onChange={(label) => {
          const next = TYPES.find((item) => item.label === label);
          if (next) setTipo(next.id);
        }} />
    </View>

    <View style={styles.formGroup}>
      <Text type="smallBold" style={styles.formLabel}>Dirigido a</Text>
      <Chips values={AUDIENCES.map((item) => item.label)} value={AUDIENCES.find((item) => item.id === para)?.label ?? 'Todos los vecinos'}
        onChange={(label) => {
          const next = AUDIENCES.find((item) => item.label === label);
          if (next) setPara(next.id);
        }} />
      <Text type="small" themeColor="textSecondary" style={styles.hint}>
        {AUDIENCES.find((item) => item.id === para)?.detail}
      </Text>
      {para === 'zona' ? <Field label="Sector o zona" icon="📍" placeholder="Ej. Sector 2, Urbanización Las Palmeras"
        value={sector} onChangeText={setSector} /> : null}
    </View>

    <AppButton title={sending ? 'Enviando…' : 'Enviar aviso masivo'} loading={sending}
      disabled={sending || !titulo.trim() || !contenido.trim()} onPress={() => void send()} />

    <SectionTitle action={<Badge tone="gray">{notifications.length} en total</Badge>}>Bandeja de avisos</SectionTitle>
    {demo ? <Notice>Avisos de demostración: aplica la migración del Módulo 7 para persistirlos en Supabase y compartirlos con los demás dispositivos.</Notice> : null}
    {loading ? <ActivityIndicator color={UI.primary} />
      : notifications.length ? notifications.map((item) => <NoticeCard key={item.id} notification={item}
        onRead={() => void markAsRead(item.id)} />)
        : <EmptyState icon="📣" title="Sin avisos enviados" description="Redacta el primer aviso para que aparezca en esta bandeja." />}
    <AppButton secondary title="Actualizar bandeja" loading={loading} onPress={refresh} />
  </AppScreen>;
}

/** Ruta /notifications: elige la bandeja según el rol de la sesión. */
export default function NotificationsScreen() {
  const { profile } = useSession();
  if (profile?.role === 'conductor') return <CollectorNotificationsScreen />;
  if (profile?.role === 'administrativo') return <AdminNotificationsScreen />;
  return <CitizenNotificationsScreen />;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  noticeCard: { gap: 10 },
  noticeHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  noticeEmoji: { fontSize: 19, lineHeight: 25 },
  noticeTitle: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: UI.ink },
  noticeTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  noticeBody: { fontSize: 13, lineHeight: 19 },
  noticeFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  formGroup: { gap: 8 },
  formLabel: { color: '#446054', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { fontSize: 11.5, lineHeight: 16 },
});

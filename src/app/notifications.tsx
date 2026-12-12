import { useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, AppScreen, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { isRemoteImage } from '@/lib/remote-image';
import { RemoteImage } from '@/components/ui/remote-image';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import {
  NOTICE_AUDIENCES, bannerLocationLabel, formatNoticeDate,
  noticeAudienceLabel, noticeTypeMeta, uploadNoticeImage,
  useNotifications, type AppNotification, type NoticeAudience, type NoticeType,
} from '@/lib/notifications';

/** Audiencias del formulario; "Zona / sector" ya no se ofrece. */
const AUDIENCES = NOTICE_AUDIENCES.filter((item) => item.id !== 'zona');

/**
 * Módulo 7 · Centro de Notificaciones y Avisos de recolección.
 *
 * Ciudadanos y conductores ven su bandeja; el administrador redacta y envía
 * avisos para todos los vecinos, una zona o el personal operativo. También se
 * abre desde la app móvil (Inicio → Avisos y Servicios → Avisos).
 */

function NoticeCard({ notification, onRead, onDelete, deleting = false }: {
  notification: AppNotification;
  onRead: () => void;
  /** Solo el administrador puede eliminar avisos. */
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const meta = noticeTypeMeta(notification.tipo);
  const [confirming, setConfirming] = useState(false);
  return <Card style={styles.noticeCard}>
    <View style={styles.noticeHead}>
      <View style={styles.noticeIcon}>
        <Text style={styles.noticeEmoji}>{meta.icon}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={styles.noticeTitle}>{notification.titulo}</Text>
        <Text type="small" themeColor="textSecondary">{noticeAudienceLabel(notification)}</Text>
      </View>
      <View style={styles.noticeTags}>
        <Badge tone={meta.tone}>{meta.label}</Badge>
        {notification.banner
          ? <Badge tone="blue">📌 Banner · {bannerLocationLabel(notification.banner_ubicacion)}</Badge>
          : null}
        {notification.leido ? <Badge tone="gray">Leído</Badge> : <Badge tone="amber" dot>Nuevo</Badge>}
      </View>
    </View>
    <Text type="small" themeColor="textSecondary" style={styles.noticeBody}>{notification.contenido}</Text>
    <RemoteImage uri={notification.imagen_url} style={styles.noticeImage}
      accessibilityLabel={`Imagen del aviso: ${notification.titulo}`} />
    <View style={styles.noticeFoot}>
      <Text type="small" themeColor="textSecondary">{formatNoticeDate(notification.fecha_enviado || notification.created_at)}</Text>
      <View style={styles.noticeActions}>
        {notification.leido ? null : <AppButton compact variant="secondary" title="Marcar leído"
          disabled={deleting} onPress={onRead} />}
        {onDelete ? <AppButton compact variant="danger" title="Eliminar" disabled={deleting || confirming}
          onPress={() => setConfirming(true)} /> : null}
      </View>
    </View>
    {onDelete && confirming ? <View style={styles.confirmBox}>
      <Text type="small" style={{ flex: 1 }}>
        ¿Eliminar este aviso? Dejará de mostrarse en la bandeja de los destinatarios y no se podrá recuperar.
      </Text>
      <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting}
        onPress={() => { setConfirming(false); onDelete(); }} />
      <AppButton compact variant="secondary" title="Cancelar" disabled={deleting}
        onPress={() => setConfirming(false)} />
    </View> : null}
  </Card>;
}

function InboxScreen({ role, emptyIcon }: { role: 'ciudadano' | 'conductor'; emptyIcon: string }) {
  const { notifications, loading, demo, markAsRead, unreadCount, refresh } = useNotifications(role);

  return <AppScreen title={role === 'conductor' ? 'Notificaciones' : 'Avisos de recolección'} subtitle="Pillcomarca · EcoPillco">
    <View style={styles.topRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text type="subtitle">{role === 'conductor' ? 'Avisos operativos' : 'Avisos sobre el servicio de recolección'}</Text>
        <Text type="small" themeColor="textSecondary">
          {role === 'conductor'
            ? 'Mensajes del equipo administrativo para tu jornada de recolección.'
            : 'Horarios, alertas y campañas del servicio de recolección.'}
        </Text>
      </View>
      <Badge tone={unreadCount ? 'amber' : 'gray'} dot={unreadCount > 0}>{unreadCount ? `${unreadCount} sin leer` : 'Todo leído'}</Badge>
    </View>

    {demo ? <Notice>Avisos de demostración: la tabla notificaciones aún no existe en Supabase. Aplica la migración del Módulo 7 para recibir los avisos reales.</Notice> : null}

    {loading ? <ActivityIndicator color={UI.primary} />
      : notifications.length ? notifications.map((item) => <NoticeCard key={item.id} notification={item}
        onRead={() => void markAsRead(item.id)} />)
        : <EmptyState icon={emptyIcon} title="Sin notificaciones" description="Cuando la municipalidad envíe un aviso sobre el servicio de recolección aparecerá en esta bandeja." />}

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
  const { profile } = useSession();
  const [titulo, setTitulo] = useState('');
  const [contenido, setContenido] = useState('');
  const [tipo] = useState<NoticeType>('horario');
  const [para, setPara] = useState<NoticeAudience>('todos');
  const [inboxFilter, setInboxFilter] = useState('Todos');
  const [imagen, setImagen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const { notifications, loading, demo, markAsRead, addLocal, remove, unreadCount, refresh } = useNotifications('administrativo');

  const pickImage = async () => {
    if (picking || sending) return;
    setPicking(true); setFeedback(''); setFeedbackError('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a tus fotos para elegir la imagen del aviso.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
      if (!result.canceled && result.assets?.[0]) setImagen(result.assets[0].uri);
    } catch (caught) {
      setFeedbackError(caught instanceof Error ? caught.message : 'No pudimos abrir la galería de imágenes.');
    } finally {
      setPicking(false);
    }
  };

  const send = async () => {
    setFeedback(''); setFeedbackError('');
    if (titulo.trim().length < 5) { setFeedbackError('El título debe tener al menos 5 caracteres.'); return; }
    if (contenido.trim().length < 10) { setFeedbackError('El contenido debe tener al menos 10 caracteres.'); return; }

    const now = new Date().toISOString();
    setSending(true);

    let imagenUrl = imagen;
    let imageNote = '';
    if (imagen && !/^https?:\/\//i.test(imagen)) {
      const uploaded = await uploadNoticeImage(imagen, profile?.id);
      if (uploaded) imagenUrl = uploaded;
      else {
        imagenUrl = null;
        imageNote = ' La imagen no se pudo subir; el aviso se guardó sin imagen. Revisa el bucket avisos y sus permisos.';
      }
    }
    const storedImageUrl = isRemoteImage(imagenUrl) ? imagenUrl : null;

    const optimistic: AppNotification = {
      id: `local-${Date.now()}`,
      titulo: titulo.trim(),
      contenido: contenido.trim(),
      tipo,
      para,
      sector: null,
      fecha_enviado: now,
      leido: false,
      created_at: now,
      banner: false,
      banner_ubicacion: null,
      imagen_url: storedImageUrl,
    };

    const base = {
      titulo: optimistic.titulo,
      contenido: optimistic.contenido,
      tipo,
      para,
      sector: optimistic.sector,
      leido: false,
      fecha_enviado: now,
      created_at: now,
      updated_at: now,
      banner: optimistic.banner,
      banner_ubicacion: optimistic.banner_ubicacion,
    };
    let { error } = await supabase.from('notificaciones').insert({ ...base, imagen_url: storedImageUrl });
    if (error && /imagen_url/i.test(`${error.message} ${error.details || ''}`)) {
      // La migración que agrega la imagen aún no se aplicó: guarda el aviso sin ella.
      const retry = await supabase.from('notificaciones').insert(base);
      error = retry.error;
      if (!error) {
        imageNote = ' La imagen no se guardó en Supabase: aplica la migración del Módulo 7 (columna imagen_url) para incluirla.';
      }
    }
    setSending(false);
    addLocal(optimistic);
    setTitulo(''); setContenido(''); setImagen(null);
    setFeedback(error
      ? 'El aviso quedó en esta bandeja, pero no se pudo guardar en Supabase. Aplica la migración del Módulo 7 para enviarlo a todos los dispositivos.'
      : `Aviso enviado a los destinatarios seleccionados.${imageNote}`);
    setFeedbackError('');
  };

  /** Deja el formulario en blanco para redactar un aviso nuevo. */
  const resetForm = () => {
    setTitulo(''); setContenido(''); setImagen(null);
    setPara('todos');
    setFeedback('Formulario listo: redacta arriba el nuevo aviso y envíalo.'); setFeedbackError('');
  };

  const deleteNotice = async (id: string) => {
    setDeletingId(id); setFeedback(''); setFeedbackError('');
    const ok = await remove(id);
    setDeletingId(null);
    if (ok) {
      setFeedback('Aviso eliminado. Redacta arriba el nuevo aviso que lo reemplazará.');
    } else {
      setFeedbackError('No se pudo eliminar el aviso. Verifica los permisos de la cuenta y la migración de Supabase.');
    }
  };

  const visibleNotices = notifications.filter((item) => {
    if (inboxFilter === 'Todos') return true;
    if (inboxFilter === 'Conductores') return item.para === 'conductor' || item.para === 'personal';
    return item.para === 'ciudadano' || item.para === 'zona';
  });

  return <AppScreen title="Avisos de recolección" subtitle="Pillcomarca · EcoPillco">
    <View style={styles.topRow}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text type="subtitle">Centro de avisos</Text>
        <Text type="small" themeColor="textSecondary">
          Redacta un mensaje y elige quién lo recibe. Llega a la bandeja de la app de cada destinatario.
        </Text>
      </View>
      <Badge tone={unreadCount ? 'amber' : 'gray'} dot={unreadCount > 0}>{`${notifications.length} aviso(s)`}</Badge>
    </View>

    {feedback && !feedback.includes('no se pudo') ? <Notice success>{feedback}</Notice> : null}
    {feedback && feedback.includes('no se pudo') ? <Notice>{feedback}</Notice> : null}
    {feedbackError ? <Notice error>{feedbackError}</Notice> : null}

    <SectionTitle action={<AppButton compact variant="secondary" title="Nuevo aviso"
      disabled={sending || picking} onPress={resetForm} />}>Redactar aviso</SectionTitle>

    <View style={styles.formGroup}>
      <Field label="Título del aviso" icon="✏️" placeholder="Ej. Cambio de horario de recolección"
        value={titulo} onChangeText={setTitulo} maxLength={200} />
    </View>

    <View style={styles.formGroup}>
      <Field label="Contenido" multiline placeholder="Explica el aviso con claridad para ciudadanos o conductores…"
        value={contenido} onChangeText={setContenido} maxLength={2000} />
    </View>

    <View style={styles.formGroup}>
      <Text type="smallBold" style={styles.formLabel}>Imagen del aviso (opcional)</Text>
      {imagen
        ? <Image source={{ uri: imagen }} style={styles.preview}
          accessibilityLabel="Vista previa de la imagen del aviso" resizeMode="cover" />
        : <View style={styles.previewEmpty}>
          <Text style={styles.previewIcon}>🖼️</Text>
          <Text type="small" themeColor="textSecondary">Sin imagen seleccionada</Text>
        </View>}
      <View style={styles.imageActions}>
        <AppButton compact variant="secondary"
          title={picking ? 'Abriendo galería…' : imagen ? 'Cambiar imagen' : 'Subir imagen'}
          loading={picking} disabled={sending} onPress={() => void pickImage()} />
        {imagen ? <AppButton compact variant="secondary" title="Quitar imagen"
          disabled={sending || picking} onPress={() => setImagen(null)} /> : null}
      </View>
      <Text type="small" themeColor="textSecondary" style={styles.hint}>
        Elige cualquier imagen de tu galería (JPG, PNG, WEBP o GIF, hasta 5 MB). Se mostrará dentro del aviso en la app de los destinatarios.
      </Text>
    </View>

    <View style={styles.formGroup}>
      <Text type="smallBold" style={styles.formLabel}>Dirigido a</Text>
      <Chips values={AUDIENCES.map((item) => item.label)}
        value={AUDIENCES.find((item) => item.id === para)?.label ?? 'Todos'}
        onChange={(label) => {
          const next = AUDIENCES.find((item) => item.label === label);
          if (next) setPara(next.id);
        }} />
      <Text type="small" themeColor="textSecondary" style={styles.hint}>
        {AUDIENCES.find((item) => item.id === para)?.detail}
      </Text>
    </View>

    <AppButton title={sending ? 'Enviando…' : 'Enviar aviso de recolección'} loading={sending}
      disabled={sending || picking || !titulo.trim() || !contenido.trim()} onPress={() => void send()} />

    <SectionTitle action={<Badge tone="gray">{visibleNotices.length} de {notifications.length}</Badge>}>Bandeja de avisos</SectionTitle>
    <Chips values={['Todos', 'Ciudadanos', 'Conductores']} value={inboxFilter} onChange={setInboxFilter} />
    {demo ? <Notice>Avisos de demostración: aplica la migración del Módulo 7 para persistirlos en Supabase y compartirlos con los demás dispositivos.</Notice> : null}
    {loading ? <ActivityIndicator color={UI.primary} />
      : visibleNotices.length ? visibleNotices.map((item) => <NoticeCard key={item.id} notification={item}
        onRead={() => void markAsRead(item.id)}
        onDelete={() => void deleteNotice(item.id)}
        deleting={deletingId === item.id} />)
        : <EmptyState icon="📣" title="Sin avisos en esta vista"
          description={notifications.length
            ? 'No hay avisos dirigidos a este público. Cambia el filtro para ver los demás.'
            : 'Redacta el primer aviso para que aparezca en esta bandeja.'} />}
    <AppButton secondary title="Actualizar bandeja" loading={loading} onPress={refresh} />
  </AppScreen>;
}

/** Ruta /notifications: elige la bandeja según el rol de la sesión. */
export default function NotificationsScreen() {
  const { profile } = useSession();
  if (profile?.role === 'conductor') return <CollectorNotificationsScreen />;
  if (profile?.role === 'administrativo' || profile?.role === 'supervisor') return <AdminNotificationsScreen />;
  return <CitizenNotificationsScreen />;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  noticeCard: { gap: 10 },
  noticeHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.tint },
  noticeEmoji: { fontSize: 19, lineHeight: 25 },
  noticeTitle: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: UI.ink },
  noticeTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  noticeBody: { fontSize: 13, lineHeight: 19 },
  noticeImage: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: '#E6EBF3' },
  noticeFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  noticeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  confirmBox: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8,
    backgroundColor: '#FDF1EF', borderWidth: 1, borderColor: '#F3C9C2', borderRadius: 12, padding: 10,
  },
  formGroup: { gap: 8 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { fontSize: 11.5, lineHeight: 16 },
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: '#E6EBF3' },
  previewEmpty: {
    width: '100%', aspectRatio: 16 / 9, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed',
    borderColor: UI.border, backgroundColor: UI.surface,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  previewIcon: { fontSize: 26, lineHeight: 32 },
  imageActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

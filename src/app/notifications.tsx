import { useState, useEffect } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Text as RNText, RefreshControl } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, AppButton, Badge, Card, EmptyState, Notice, SectionTitle, Chips } from '@/components/ui/app-ui';
import { supabase } from '@/lib/supabase';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';

/**
 * Módulo 7: Centro de Notificaciones y Avisos Masivos
 */

/** Interfaz para una notificación */
interface Notification {
  id: string;
  titulo: string;
  contenido: string;
  tipo: string;
  para: string;
  sector?: string;
  fecha_enviado?: string;
  leido: boolean;
  created_at: string;
}

/**
 * Hook personalizado para cargar notificaciones según el rol
 */
function useNotifications(userRole: 'ciudadano' | 'conductor' | 'administrativo') {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadNotifications() {
      try {
        let query = supabase
          .from('notificaciones')
          .select('*')
          .order('created_at', { ascending: false });

        if (userRole !== 'administrativo') {
          query = query.eq('para', 'todos');
        }

        const { data, error } = await query;

        if (error) throw error;

        const items = (data || []).map((n: any) => ({
          id: n.id,
          titulo: n.titulo,
          contenido: n.contenido,
          tipo: n.tipo,
          para: n.para,
          sector: n.sector,
          fecha_enviado: n.fecha_enviado,
          leido: n.leido,
          created_at: n.created_at,
        }));

        setNotifications(items);
        const unread = items.filter((n) => !n.leido).length;
        setUnreadCount(unread > 0 ? unread : 0);
      } catch (err) {
        console.error('Error cargando notificaciones:', err);
      } finally {
        setLoading(false);
      }
    }

    loadNotifications();
  }, [userRole]);

  const markAsRead = async (notificationId: string) => {
    try {
      await supabase.from('notificaciones').update({ leido: true }).eq('id', notificationId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, leido: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Error marcando notificación como leída:', err);
    }
  };

  return {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    refresh: () => setLoading(true),
  };
}

/** Pantalla de Notificaciones para Ciudadano */
export function CitizenNotificationsScreen() {
  const { profile } = useSession();
  const { notifications, unreadCount, loading, markAsRead, refresh } = useNotifications('ciudadano');

  const noReadBadge = unreadCount > 0 ? <Badge tone="amber" dot>{unreadCount} nuevos</Badge> : null;

  return <AppScreen title="Notificaciones" subtitle="Pillcomarca · EcoPillco" back={false}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {loading ? (
        <View style={styles.loadingState}>
          <Text type="small" themeColor="textSecondary" style={styles.loadingText}>Cargando notificaciones...</Text>
        </View>
      ) : notifications.length === 0 ? (
        <EmptyState title="Sin notificaciones" description="No tienes avisos nuevos en este momento." icon="📬" />
      ) : (
        <>
          {noReadBadge}
          <SectionTitle />{notifications.map((n) => (
            <Card key={n.id} style={styles.notificationCard}>
              <View style={styles.notificationHeader}>
                <View style={styles.notificationBadge}>
                  {n.tipo === 'alerta' ? (
                    <Text style={[styles.badgeEmoji, { color: '#EF4444' }]}>⚠️</Text>
                  ) : n.tipo === 'horario' ? (
                    <Text style={[styles.badgeEmoji, { color: UI.primary }]}>🕐</Text>
                  ) : n.tipo === 'campaña' ? (
                    <Text style={[styles.badgeEmoji, { color: '#10B981' }]}>📢</Text>
                  ) : n.tipo === 'mantenimiento' ? (
                    <Text style={[styles.badgeEmoji, { color: '#F59E0B' }]}>🔧</Text>
                  ) : (
                    <Text style={[styles.badgeEmoji, { color: UI.muted }]}>ℹ️</Text>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text type="smallBold" style={styles.notificationTitle}>{n.titulo}</Text>
                  <Text type="small" themeColor="textSecondary" style={styles.notificationSub}>
                    {n.para === 'todos' ? 'Para todos los vecinos' : n.sector ? `Sector: ${n.sector}` : ''}
                  </Text>
                </View>
                {n.leido ? null : (
                  <View style={styles.unreadIndicator} />
                )}
              </View>
              <Text type="small" themeColor="textSecondary" style={styles.notificationBody}>
                {n.contenido}
              </Text>
              <View style={styles.notificationFooter}>
                <Text type="tiny" themeColor="textSecondary">
                  {n.fecha_enviado ? new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'hour:numeric' }).format(new Date(n.fecha_enviado)) : 'Hoy'}
                </Text>
                <AppButton
                  variant="link"
                  size="small"
                  onPress={() => markAsRead(n.id)}
                >
                  {n.leido ? 'Leído' : 'Marcar leído'}
                </AppButton>
              </View>
            </Card>
          ))}
        </>
      )}
    </ScrollView>
    <AppButton
      variant="primary"
      style={{ margin: 16, width: '100%' }}
      onPress={refresh}
    >
      {loading ? 'Actualizando…' : 'Actualizar'}
    </AppButton>
  </AppScreen>;
}

/** Pantalla de Notificaciones para Conductor/Operativo */
export function CollectorNotificationsScreen() {
  const { profile } = useSession();
  const { notifications, unreadCount, loading, markAsRead, refresh } = useNotifications('conductor');

  const noReadBadge = unreadCount > 0 ? <Badge tone="amber" dot>{unreadCount} nuevos</Badge> : null;

  return <AppScreen title="Notificaciones" subtitle="Pillcomarca · EcoPillco" back={false}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {loading ? (
        <View style={styles.loadingState}>
          <Text type="small" themeColor="textSecondary" style={styles.loadingText}>Cargando notificaciones...</Text>
        </View>
      ) : notifications.length === 0 ? (
        <EmptyState title="Sin notificaciones" description="No hay avisos operativos nuevos." icon="🚛" />
      ) : (
        <>
          {noReadBadge}
          <SectionTitle />{notifications.map((n) => (
            <Card key={n.id} style={styles.notificationCard}>
              <View style={styles.notificationHeader}>
                <View style={styles.notificationBadge}>
                  {n.tipo === 'alerta' ? (
                    <Text style={[styles.badgeEmoji, { color: '#EF4444' }]}>⚠️</Text>
                  ) : n.tipo === 'horario' ? (
                    <Text style={[styles.badgeEmoji, { color: UI.primary }]}>🕐</Text>
                  ) : n.tipo === 'campaña' ? (
                    <Text style={[styles.badgeEmoji, { color: '#10B981' }]}>📢</Text>
                  ) : n.tipo === 'mantenimiento' ? (
                    <Text style={[styles.badgeEmoji, { color: '#F59E0B' }]}>🔧</Text>
                  ) : (
                    <Text style={[styles.badgeEmoji, { color: UI.muted }]}>ℹ️</Text>
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text type="smallBold" style={styles.notificationTitle}>{n.titulo}</Text>
                  <Text type="small" themeColor="textSecondary" style={styles.notificationSub}>
                    {n.para === 'personal' ? 'Personal Operativo' : n.sector ? `Sector: ${n.sector}` : ''}
                  </Text>
                </View>
                {n.leido ? null : (
                  <View style={styles.unreadIndicator} />
                )}
              </View>
              <Text type="small" themeColor="textSecondary" style={styles.notificationBody}>
                {n.contenido}
              </Text>
              <View style={styles.notificationFooter}>
                <Text type="tiny" themeColor="textSecondary">
                  {n.fecha_enviado ? new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'hour:numeric' }).format(new Date(n.fecha_enviado)) : 'Hoy'}
                </Text>
                <AppButton
                  variant="link"
                  size="small"
                  onPress={() => markAsRead(n.id)}
                >
                  {n.leido ? 'Leído' : 'Marcar leído'}
                </AppButton>
              </View>
            </Card>
          ))}
        </>
      )}
    </ScrollView>
    <AppButton
      variant="primary"
      style={{ margin: 16, width: '100%' }}
      onPress={refresh}
    >
      {loading ? 'Actualizando…' : 'Actualizar'}
    </AppButton>
  </AppScreen>;
}

/** Pantalla de Redacción y Envío de Avisos Masivos (Solo Administrador) */
export function AdminNotificationsScreen() {
  const [titulo, setTitulo] = useState('');
  const [contenido, setContenido] = useState('');
  const [tipo, setTipo] = useState<'horario' | 'alerta' | 'campaña' | 'mantenimiento' | 'otro'>('horario');
  const [para, setPara] = useState<'todos' | 'zona' | 'personal' | 'ciudadano'>('todos');
  const [sector, setSector] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { profile } = useSession();

  const handleEnviar = async () => {
    if (!titulo.trim() || !contenido.trim()) {
      alert('Por favor completa el título y el contenido del aviso.');
      return;
    }

    setEnviando(true);
    try {
      const { error } = await supabase.from('notificaciones').insert({
        titulo,
        contenido,
        tipo,
        para,
        sector: para === 'zona' && sector ? sector : null,
        leido: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      if (error) throw error;

      setTitulo('');
      setContenido('');
      setTipo('horario');
      setPara('todos');
      setSector('');

      alert('Aviso masivo enviado correctamente a los destinatarios seleccionados.');
    } catch (err: any) {
      console.error('Error al enviar aviso:', err);
      alert(`Error al enviar el aviso: ${err.message || 'Inténtalo de nuevo.'}`);
    } finally {
      setEnviando(false);
    }
  };

  return <AppScreen title="Avisos Masivos" subtitle="Pillcomarca · EcoPillco" back={false}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SectionTitle title="Redactar Aviso Masivo" />

      <View style={styles.formGroup}>
        <Text type="smallBold" themeColor="textSecondary">Título</Text>
        <RNText
          style={styles.input}
          value={titulo}
          onChangeText={setTitulo}
          placeholder="Ej: Cambio de horario de recolección selectiva"
          disabled={enviando}
        />
      </View>

      <View style={styles.formGroup}>
        <Text type="smallBold" themeColor="textSecondary">Contenido</Text>
        <RNText
          style={styles.textarea}
          value={contenido}
          onChangeText={setContenido}
          placeholder="Describe el aviso o alerta para los vecinos..."
          multiline
          disabled={enviando}
          rows={4}
        />
      </View>

      <View style={styles.formGroup}>
        <Text type="smallBold" themeColor="textSecondary">Tipo de Aviso</Text>
        <Chips
          values={['Horario', 'Alerta', 'Campaña', 'Mantenimiento', 'Otro']}
          value={tipo}
          onChange={setTipo}
        />
      </View>

      <View style={styles.formGroup}>
        <Text type="smallBold" themeColor="textSecondary">Dirigido a</Text>
        <Chips
          values={['Todos los Vecinos', 'Por Zona/Sector', 'Personal Operativo/Conductores', 'Ciudadanos Específicos']}
          value={para}
          onChange={setPara}
        />
      </View>

      {para === 'zona' || para === 'personal' ? (
        <View style={styles.formGroup}>
          <Text type="smallBold" themeColor="textSecondary">Sector o Destinatarios</Text>
          <RNText
            style={styles.input}
            value={sector}
            onChangeText={setSector}
            placeholder="Ej: Sector 1, Urbanización Las Palmeras..."
            disabled={enviando}
          />
        </View>
      ) : null}

      <View style={styles.actions}>
        <AppButton
          variant="danger"
          size="small"
          style={{ width: '100%', padding: 12, marginRight: 8 }}
          disabled={enviando || !titulo.trim() || !contenido.trim()}
          onPress={() => handleEnviar()}
        >
          {enviando ? 'Enviando…' : 'Enviar Aviso Masivo'}
        </AppButton>
      </View>
    </ScrollView>
  </AppScreen>;
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  formGroup: { marginBottom: 16 },
  input: {
    borderWidth: 1,
    borderColor: UI.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    backgroundColor: UI.backgroundElement,
    marginTop: 4,
    marginBottom: 4,
  },
  textarea: {
    borderWidth: 1,
    borderColor: UI.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    backgroundColor: UI.backgroundElement,
    marginTop: 4,
    marginBottom: 4,
    minHeight: 100,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 20,
    gap: 8,
  },
  notificationCard: {
    backgroundColor: UI.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0C3A23',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  notificationBadge: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgeEmoji: { fontSize: 18, lineHeight: 24 },
  notificationTitle: { fontSize: 15, fontWeight: '600', color: UI.ink },
  notificationSub: { fontSize: 11, color: UI.muted },
  notificationBody: { fontSize: 13, lineHeight: 1.5, color: UI.text },
  notificationFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: UI.border,
  },
  unreadIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    backgroundColor: '#EF4444',
    borderRadius: 999,
  },
  loadingState: {
    padding: 40,
    textAlign: 'center',
  },
  loadingText: { fontSize: 14, color: UI.muted },
});

/** Ruta /notifications: elige la bandeja según el rol de la sesión. */
export default function NotificationsScreen() {
  const { profile } = useSession();
  if (profile?.role === 'conductor') return <CollectorNotificationsScreen />;
  if (profile?.role === 'administrativo') return <AdminNotificationsScreen />;
  return <CitizenNotificationsScreen />;
}
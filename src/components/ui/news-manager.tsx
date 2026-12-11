import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import {
  NEWS_CATEGORIES, addDaysToNewsDate, deleteNews, draftFromNews, emptyNewsDraft,
  formatNewsDate, loadNews, newsCategoryMeta, newsDateStamp, newsStatus, newsStatusMeta,
  saveNews, sortNews, uploadNewsImage, validateNewsDraft,
  type NewsDraft, type NewsPost, type NewsSource, type NewsStatus,
} from '@/lib/news';

type NewsFilter = NewsStatus | 'todas';

const FILTERS: { id: NewsFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'publicada', label: 'Publicadas' },
  { id: 'programada', label: 'Programadas' },
  { id: 'oculta', label: 'Ocultas' },
];

/** Atajos para la fecha de publicación. */
const DATE_SHORTCUTS = [
  { days: 0, label: 'Hoy' },
  { days: 7, label: '+7 días' },
  { days: 30, label: '+30 días' },
];

/**
 * Administrator editor for the district news: create, edit, publish, schedule
 * and hide the posts that citizens read in `/news`.
 */
export function NewsManager() {
  const { profile } = useSession();
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [source, setSource] = useState<NewsSource>('demo');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<NewsFilter>('todas');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<NewsDraft>(emptyNewsDraft);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadNews()
      .then((result) => {
        if (!active) return;
        setPosts(result.posts);
        setSource(result.source);
      })
      .catch(() => { if (active) setError('No pudimos cargar las novedades. Inténtalo otra vez.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const patch = (values: Partial<NewsDraft>) => setDraft((current) => ({ ...current, ...values }));

  const openCreate = () => {
    setDraft(emptyNewsDraft());
    setError('');
    setNotice('');
    setEditing(true);
  };

  const openEdit = (post: NewsPost) => {
    setDraft(draftFromNews(post));
    setError('');
    setNotice('');
    setEditing(true);
  };

  const pickImage = async () => {
    if (picking || saving) return;
    setPicking(true);
    setError('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a tus fotos para elegir la imagen de la novedad.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.7, allowsEditing: true, aspect: [16, 9], mediaTypes: ['images'],
      });
      if (!result.canceled && result.assets?.[0]) patch({ imageUrl: result.assets[0].uri });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la galería de imágenes.');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (saving || picking) return;
    const problem = validateNewsDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      let imageUrl = draft.imageUrl?.trim() || null;
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        try {
          imageUrl = await uploadNewsImage(imageUrl, profile?.id || 'admin');
        } catch (uploadError) {
          setError(`No se pudo subir la imagen: ${uploadError instanceof Error ? uploadError.message : 'inténtalo otra vez.'}`);
          return;
        }
      }
      const result = await saveNews({ ...draft, imageUrl });
      setPosts((list) => sortNews([
        result.post,
        ...list.filter((item) => item.id !== result.post.id),
      ]));
      setEditing(false);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Novedad "${result.post.title}" guardada y publicada en la app de los ciudadanos.`
        : `Novedad "${result.post.title}" guardada en este dispositivo. Aplica la migración de novedades para publicarla en todos los teléfonos.`);
    } catch {
      setError('No pudimos guardar la novedad. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (post: NewsPost, active: boolean) => {
    if (busy) return;
    setBusy(post.id); setError(''); setNotice('');
    try {
      const result = await saveNews({ ...draftFromNews(post), active });
      setPosts((list) => sortNews([
        result.post,
        ...list.filter((item) => item.id !== result.post.id),
      ]));
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Novedad ${active ? 'publicada' : 'oculta'} en Supabase.`
        : `Novedad ${active ? 'publicada' : 'oculta'} en este dispositivo. Se sincronizará cuando la sesión tenga permisos administrativos.`);
    } catch {
      setError('No pudimos cambiar el estado de la novedad.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id); setError(''); setNotice('');
    try {
      const result = await deleteNews(id);
      setPosts((list) => list.filter((item) => item.id !== id));
      setConfirmId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Novedad eliminada de este dispositivo y de Supabase.'
        : 'Novedad eliminada de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No pudimos eliminar la novedad. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const visible = posts.filter((item) => filter === 'todas' || newsStatus(item) === filter);
  const counts = {
    publicadas: posts.filter((item) => newsStatus(item) === 'publicada').length,
    programadas: posts.filter((item) => newsStatus(item) === 'programada').length,
    ocultas: posts.filter((item) => newsStatus(item) === 'oculta').length,
  };
  const selectedCategory = newsCategoryMeta(draft.category);
  const localImage = !!draft.imageUrl && !/^https?:\/\//i.test(draft.imageUrl);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Comunicación del distrito</Badge>
        <Text type="subtitle">Novedades</Text>
        <Text type="small" themeColor="textSecondary">
          Publica noticias, campañas y avisos que verán los ciudadanos en el menú «Novedades»
          de su app. Puedes programar la fecha de publicación u ocultarlas sin eliminarlas.
        </Text>
      </View>
      <AppButton compact icon="＋" title="Nueva novedad" onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source === 'demo'
      ? <Notice>Estás viendo novedades de demostración. Aplica la migración de novedades en Supabase para publicar contenidos reales.</Notice>
      : source === 'local'
        ? <Notice>Los cambios se guardan en este dispositivo. Para publicarlos al instante en la app de los ciudadanos, inicia sesión con una cuenta administrativa real y aplica la migración de novedades.</Notice>
        : <Notice success>Conectado a Supabase: las novedades publicadas aparecen en la app de los ciudadanos.</Notice>}

    <View style={styles.stats}>
      <Stat value={counts.publicadas} label="publicadas" icon="🟢" />
      <Stat value={counts.programadas} label="programadas" icon="🗓️" />
      <Stat value={counts.ocultas} label="ocultas" icon="⏸️" />
    </View>

    <SectionTitle action={<Badge tone="gray">{visible.length} novedad(es)</Badge>}>Novedades del distrito</SectionTitle>
    <Chips values={FILTERS.map((item) => item.label)}
      value={FILTERS.find((item) => item.id === filter)?.label ?? 'Todas'}
      onChange={(label) => setFilter(FILTERS.find((item) => item.label === label)?.id ?? 'todas')} />

    {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((post) => {
      const category = newsCategoryMeta(post.category);
      const status = newsStatus(post);
      const statusMeta = newsStatusMeta(status);
      return <Card key={post.id} style={styles.card}>
        <View style={styles.cardHead}>
          <View style={[styles.icon, { backgroundColor: category.tint }]}>
            <Text style={styles.emoji}>{category.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={styles.badges}>
              <Badge tone={category.tone}>{post.category}</Badge>
              <Badge tone={statusMeta.tone} dot={status === 'publicada'}>{statusMeta.label}</Badge>
            </View>
            <Text style={styles.cardTitle} numberOfLines={2}>{post.title}</Text>
          </View>
          {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={styles.thumbnail}
            accessibilityLabel="Imagen de la novedad" resizeMode="cover" /> : null}
        </View>

        <Text style={styles.cardDescription} numberOfLines={3}>{post.description}</Text>

        <View style={styles.metaBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🗓️</Text>
            <Text style={styles.metaText}>
              {status === 'programada' ? 'Se publicará el ' : 'Publicada el '}
              {formatNewsDate(post.publishedAt)}
            </Text>
          </View>
          {status === 'programada' ? <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🔔</Text>
            <Text style={styles.metaText}>Aparecerá automáticamente en la app de los ciudadanos ese día.</Text>
          </View> : null}
        </View>

        <View style={styles.actionRow}>
          <AppButton compact variant={post.active ? 'secondary' : 'primary'}
            title={post.active ? 'Ocultar' : 'Publicar'}
            loading={busy === post.id} disabled={!!deleting || (!!busy && busy !== post.id)}
            onPress={() => void changeActive(post, !post.active)} />
          <AppButton compact variant="secondary" title="Editar" disabled={!!busy || !!deleting} onPress={() => openEdit(post)} />
          <AppButton compact variant="danger" title="Eliminar" loading={deleting === post.id}
            disabled={!!busy || (!!deleting && deleting !== post.id)} onPress={() => setConfirmId(post.id)} />
        </View>

        {confirmId === post.id ? <View style={styles.confirmBox}>
          <Text type="small" style={{ flex: 1 }}>¿Eliminar esta novedad? Dejará de mostrarse en la app de los ciudadanos.</Text>
          <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === post.id}
            onPress={() => void remove(post.id)} />
          <AppButton compact variant="secondary" title="Cancelar" disabled={deleting === post.id}
            onPress={() => setConfirmId(null)} />
        </View> : null}
      </Card>;
    }) : <EmptyState icon="📰" title="Sin novedades en esta vista"
      description="Crea una nueva novedad o cambia el filtro para revisar las existentes." />}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Novedades</Badge>
              <Text type="title">{draft.id ? 'Editar novedad' : 'Nueva novedad'}</Text>
              <Text type="small" themeColor="textSecondary">
                Este contenido aparecerá en el menú «Novedades» de la app del ciudadano.
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar formulario" disabled={saving}
              onPress={() => setEditing(false)} style={styles.closeButton}>
              <Text style={styles.closeIcon}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Título</Text>
            <Field icon="✏️" placeholder="Ej. Nueva ruta de segregación en tu zona" maxLength={160}
              value={draft.title} onChangeText={(title) => patch({ title })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Descripción</Text>
            <Field multiline icon="📝" placeholder="Escribe la novedad que verá el ciudadano…" maxLength={2000}
              value={draft.description} onChangeText={(description) => patch({ description })} editable={!saving} />
            <Text type="small" style={styles.hint}>Máximo 2000 caracteres. Usa un lenguaje claro y cercano.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Categoría</Text>
            <Chips values={NEWS_CATEGORIES.map((item) => item.id)} value={selectedCategory.id}
              onChange={(label) => {
                const match = NEWS_CATEGORIES.find((item) => item.id === label);
                if (match) patch({ category: match.id });
              }} />
            <Text type="small" style={styles.hint}>{selectedCategory.detail}</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Imagen de portada (opcional)</Text>
            {draft.imageUrl ? <Image source={{ uri: draft.imageUrl }} style={styles.preview}
              accessibilityLabel="Vista previa de la imagen" resizeMode="cover" /> :
              <View style={styles.previewEmpty}>
                <Text style={styles.previewIcon}>🖼️</Text>
                <Text type="small" style={{ color: UI.muted }}>Sin imagen seleccionada</Text>
              </View>}
            <View style={styles.imageActions}>
              <AppButton compact variant="secondary" title={picking ? 'Abriendo galería…' : 'Elegir imagen'}
                loading={picking} disabled={saving} onPress={() => void pickImage()} />
              {draft.imageUrl ? <AppButton compact variant="secondary" title="Quitar imagen"
                disabled={saving || picking} onPress={() => patch({ imageUrl: null })} /> : null}
            </View>
            <Field icon="🔗" placeholder="https://… (opcional)" autoCapitalize="none" autoCorrect={false}
              value={draft.imageUrl && /^https?:\/\//i.test(draft.imageUrl) ? draft.imageUrl : ''}
              onChangeText={(value) => patch({ imageUrl: value.trim() || null })} editable={!saving} />
            <Text type="small" style={styles.hint}>
              {localImage
                ? 'Imagen seleccionada desde este dispositivo. Se intentará subir al bucket novedades al guardar.'
                : 'Sube una imagen 16:9 o pega una URL pública de imagen.'}
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Fecha de publicación</Text>
            <Field icon="📅" placeholder="AAAA-MM-DD" maxLength={10} autoCapitalize="none"
              value={draft.publishedAt} onChangeText={(value) => patch({ publishedAt: value.trim() })} editable={!saving} />
            <Chips values={DATE_SHORTCUTS.map((item) => item.label)} value=""
              onChange={(label) => {
                const match = DATE_SHORTCUTS.find((item) => item.label === label);
                if (match) patch({ publishedAt: addDaysToNewsDate(match.days) });
              }} />
            <Text type="small" style={styles.hint}>
              Usa el formato AAAA-MM-DD. Hoy es {formatNewsDate(newsDateStamp())}; si eliges una fecha futura,
              la novedad quedará programada y se mostrará ese día.
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Estado</Text>
            <Chips values={['Publicada', 'Oculta']} value={draft.active ? 'Publicada' : 'Oculta'}
              onChange={(value) => patch({ active: value === 'Publicada' })} />
            <Text type="small" style={styles.hint}>
              «Oculta» conserva la novedad en el panel pero no la muestra a los ciudadanos.
            </Text>
          </View>
        </ScrollView>

        <View style={styles.modalFooter}>
          <AppButton title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Publicar novedad'}
            loading={saving} disabled={picking} onPress={() => void submit()} />
          <AppButton variant="secondary" title="Cancelar" disabled={saving} onPress={() => setEditing(false)} />
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  card: { gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 22, lineHeight: 28 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cardTitle: { color: UI.ink, fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3 },
  thumbnail: { width: 66, height: 66, borderRadius: 12, backgroundColor: '#E6EBF3' },
  cardDescription: { color: '#334155', fontSize: 13.5, lineHeight: 20 },
  metaBox: { backgroundColor: UI.input, borderRadius: 12, padding: 11, gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metaIcon: { fontSize: 13, lineHeight: 19 },
  metaText: { flex: 1, color: UI.muted, fontSize: 11.5, lineHeight: 17, fontWeight: '600' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  confirmBox: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8,
    backgroundColor: UI.dangerTint, borderRadius: 12, padding: 10,
  },

  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 18, paddingBottom: 28, gap: 18 },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeButton: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: UI.surface,
    borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center',
  },
  closeIcon: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: UI.muted },
  formGroup: { gap: 9 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { color: UI.muted, fontSize: 11.5, lineHeight: 16 },
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: '#E6EBF3' },
  previewEmpty: {
    width: '100%', aspectRatio: 16 / 9, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed',
    borderColor: UI.border, backgroundColor: UI.surface,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  previewIcon: { fontSize: 26, lineHeight: 32 },
  imageActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modalFooter: {
    padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1,
    borderTopColor: UI.border, backgroundColor: UI.surface,
  },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { pickImageFromLibrary } from '@/lib/pick-image';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { isRemoteImage } from '@/lib/remote-image';
import { TUTORIAL_CATEGORIES, tutorialCategory, type TutorialCategoryId } from '@/lib/tutorials';
import {
  TUTORIAL_ICON_OPTIONS, deleteTutorial, draftFromTutorial, emptyTutorialDraft,
  formatTutorialLines, loadManagedTutorials, parseTutorialLines, saveTutorial,
  sortTutorials, uploadTutorialImage, validateTutorialDraft,
  type ManagedTutorial, type TutorialDraft, type TutorialSource,
} from '@/lib/tutorials-db';

type TutorialFilter = 'todos' | 'publicados' | 'ocultos';

const FILTERS: { id: TutorialFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'publicados', label: 'Publicados' },
  { id: 'ocultos', label: 'Ocultos' },
];

type TutorialForm = {
  id?: string;
  title: string;
  category: TutorialCategoryId;
  icon: string;
  summary: string;
  intro: string;
  minutes: string;
  stepsText: string;
  tipsText: string;
  imageUrl: string | null;
  order: string;
  active: boolean;
  createdAt?: string;
};

function emptyForm(): TutorialForm {
  const draft = emptyTutorialDraft();
  return {
    title: draft.title,
    category: draft.category,
    icon: draft.icon,
    summary: draft.summary,
    intro: draft.intro,
    minutes: String(draft.minutes),
    stepsText: '',
    tipsText: '',
    imageUrl: null,
    order: String(draft.order),
    active: true,
  };
}

function formFromTutorial(tutorial: ManagedTutorial): TutorialForm {
  const draft = draftFromTutorial(tutorial);
  return {
    id: draft.id,
    title: draft.title,
    category: draft.category,
    icon: draft.icon,
    summary: draft.summary,
    intro: draft.intro,
    minutes: String(draft.minutes),
    stepsText: formatTutorialLines(draft.steps),
    tipsText: formatTutorialLines(draft.tips),
    imageUrl: draft.imageUrl ?? null,
    order: String(draft.order ?? 0),
    active: draft.active,
    createdAt: draft.createdAt,
  };
}

/**
 * Editor administrativo de tutoriales: crea, edita, publica, oculta y elimina
 * los tutoriales que los ciudadanos leen en `/tutorials`.
 */
export function TutorialManager() {
  const { profile } = useSession();
  const [tutorials, setTutorials] = useState<ManagedTutorial[]>([]);
  const [source, setSource] = useState<TutorialSource>('demo');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TutorialFilter>('todos');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<TutorialForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadManagedTutorials()
      .then((result) => {
        if (!active) return;
        setTutorials(result.tutorials);
        setSource(result.source);
      })
      .catch(() => { if (active) setError('No pudimos cargar los tutoriales. Inténtalo otra vez.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const patch = (values: Partial<TutorialForm>) => setForm((current) => ({ ...current, ...values }));

  const openCreate = () => {
    setForm({ ...emptyForm(), order: String(tutorials.length + 1) });
    setError('');
    setNotice('');
    setEditing(true);
  };

  const openEdit = (tutorial: ManagedTutorial) => {
    setForm(formFromTutorial(tutorial));
    setError('');
    setNotice('');
    setEditing(true);
  };

  const pickImage = async () => {
    if (picking || saving) return;
    setPicking(true);
    setError('');
    try {
      const picked = await pickImageFromLibrary({ aspect: [16, 9] });
      if (picked) patch({ imageUrl: picked.uri });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la galería de imágenes.');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (saving || picking) return;
    const minutes = Number(form.minutes);
    const order = Number(form.order);
    if (!Number.isFinite(minutes) || !Number.isInteger(minutes)) {
      setError('La duración debe ser un número entero de minutos.');
      return;
    }
    if (!Number.isFinite(order) || !Number.isInteger(order)) {
      setError('El orden debe ser un número entero.');
      return;
    }
    const draft: TutorialDraft = {
      id: form.id,
      category: form.category,
      icon: form.icon.trim() || '📘',
      title: form.title,
      summary: form.summary,
      intro: form.intro,
      minutes: minutes || 0,
      steps: parseTutorialLines(form.stepsText),
      tips: parseTutorialLines(form.tipsText),
      imageUrl: form.imageUrl?.trim() || null,
      order: order || 0,
      active: form.active,
      createdAt: form.createdAt,
    };
    const problem = validateTutorialDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      let imageUrl = draft.imageUrl || null;
      if (imageUrl && !isRemoteImage(imageUrl)) {
        try {
          imageUrl = await uploadTutorialImage(imageUrl, profile?.id || 'admin');
        } catch (uploadError) {
          setError(`No se pudo subir la imagen: ${uploadError instanceof Error ? uploadError.message : 'inténtalo otra vez.'}`);
          return;
        }
      }
      const result = await saveTutorial({ ...draft, imageUrl });
      setTutorials((list) => sortTutorials([
        result.tutorial,
        ...list.filter((item) => item.id !== result.tutorial.id),
      ]));
      setEditing(false);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Tutorial "${result.tutorial.title}" guardado y ${result.tutorial.active ? 'publicado' : 'oculto'} en la app de los ciudadanos.`
        : `Tutorial "${result.tutorial.title}" guardado en este dispositivo. Aplica la migración de tutoriales para publicarlo en todos los teléfonos.`);
    } catch {
      setError('No pudimos guardar el tutorial. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (tutorial: ManagedTutorial, active: boolean) => {
    if (busy) return;
    setBusy(tutorial.id); setError(''); setNotice('');
    try {
      const result = await saveTutorial({ ...draftFromTutorial(tutorial), active });
      setTutorials((list) => sortTutorials([
        result.tutorial,
        ...list.filter((item) => item.id !== result.tutorial.id),
      ]));
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Tutorial ${active ? 'publicado' : 'oculto'} en la app de los ciudadanos.`
        : `Tutorial ${active ? 'publicado' : 'oculto'} en este dispositivo. Se sincronizará cuando la sesión tenga permisos administrativos.`);
    } catch {
      setError('No pudimos cambiar el estado del tutorial.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id); setError(''); setNotice('');
    try {
      const result = await deleteTutorial(id);
      setTutorials((list) => list.filter((item) => item.id !== id));
      setConfirmId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Tutorial eliminado de la app de los ciudadanos.'
        : 'Tutorial eliminado de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No pudimos eliminar el tutorial. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const visible = tutorials.filter((item) => (
    filter === 'todos'
      || (filter === 'publicados' && item.active)
      || (filter === 'ocultos' && !item.active)
  ));
  const counts = {
    publicados: tutorials.filter((item) => item.active).length,
    ocultos: tutorials.filter((item) => !item.active).length,
  };
  const localImage = !!form.imageUrl && !isRemoteImage(form.imageUrl);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Educación ciudadana</Badge>
        <Text type="subtitle">Tutoriales</Text>
        <Text type="small" themeColor="textSecondary">
          Crea, edita, publica u oculta los tutoriales que los ciudadanos verán en el menú
          «Tutoriales» de su app. Lo que publiques aquí se refleja en la sección de tutoriales
          del portal ciudadano.
        </Text>
      </View>
      <AppButton compact icon="＋" title="Nuevo tutorial" onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source === 'demo'
      ? <Notice>Estás viendo tutoriales de demostración. Aplica la migración de tutoriales en Supabase para publicar contenidos reales.</Notice>
      : source === 'local'
        ? <Notice>Los cambios se guardan en este dispositivo. Para publicarlos al instante en la app de los ciudadanos, inicia sesión con una cuenta administrativa real y aplica la migración de tutoriales.</Notice>
        : <Notice success>Conectado a Supabase: los tutoriales publicados aparecen en la sección «Tutoriales» de la app del ciudadano.</Notice>}

    <View style={styles.stats}>
      <Stat value={tutorials.length} label="totales" icon="📚" />
      <Stat value={counts.publicados} label="publicados" icon="🟢" />
      <Stat value={counts.ocultos} label="ocultos" icon="⏸️" />
    </View>

    <SectionTitle action={<Badge tone="gray">{visible.length} tutorial(es)</Badge>}>Tutoriales del ciudadano</SectionTitle>
    <Chips values={FILTERS.map((item) => item.label)}
      value={FILTERS.find((item) => item.id === filter)?.label ?? 'Todos'}
      onChange={(label) => setFilter(FILTERS.find((item) => item.label === label)?.id ?? 'todos')} />

    {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((tutorial) => {
      const category = tutorialCategory(tutorial.category);
      return <Card key={tutorial.id} style={styles.card}>
        <View style={styles.cardHead}>
          <View style={[styles.icon, { backgroundColor: `${category.color}16` }]}>
            <Text style={styles.emoji}>{tutorial.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={styles.badges}>
              <Badge tone="blue">{category.icon} {category.label}</Badge>
              <Badge tone={tutorial.active ? 'green' : 'amber'} dot={tutorial.active}>
                {tutorial.active ? 'Publicado' : 'Oculto'}
              </Badge>
              <Badge tone="gray">Orden {tutorial.order}</Badge>
            </View>
            <Text style={styles.cardTitle} numberOfLines={2}>{tutorial.title}</Text>
          </View>
          {tutorial.imageUrl ? <Image source={{ uri: tutorial.imageUrl }} style={styles.thumbnail}
            accessibilityLabel="Imagen del tutorial" resizeMode="cover" /> : null}
        </View>

        <Text style={styles.cardDescription} numberOfLines={3}>{tutorial.summary}</Text>

        <View style={styles.metaBox}>
          <Text style={styles.metaText}>
            ⏱ {tutorial.minutes} min · {tutorial.steps.length} paso(s) · {tutorial.tips.length} consejo(s)
          </Text>
          {tutorial.intro ? <Text style={styles.metaText} numberOfLines={2}>{tutorial.intro}</Text> : null}
        </View>

        <View style={styles.actionRow}>
          <AppButton compact variant={tutorial.active ? 'secondary' : 'primary'}
            title={tutorial.active ? 'Ocultar' : 'Publicar'}
            loading={busy === tutorial.id} disabled={!!deleting || (!!busy && busy !== tutorial.id)}
            onPress={() => void changeActive(tutorial, !tutorial.active)} />
          <AppButton compact variant="secondary" title="Editar" disabled={!!busy || !!deleting} onPress={() => openEdit(tutorial)} />
          <AppButton compact variant="danger" title="Eliminar" loading={deleting === tutorial.id}
            disabled={!!busy || (!!deleting && deleting !== tutorial.id)} onPress={() => setConfirmId(tutorial.id)} />
        </View>

        {confirmId === tutorial.id ? <View style={styles.confirmBox}>
          <Text type="small" style={{ flex: 1 }}>¿Eliminar este tutorial? Dejará de mostrarse en la app de los ciudadanos.</Text>
          <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === tutorial.id}
            onPress={() => void remove(tutorial.id)} />
          <AppButton compact variant="secondary" title="Cancelar" disabled={deleting === tutorial.id}
            onPress={() => setConfirmId(null)} />
        </View> : null}
      </Card>;
    }) : <EmptyState icon="📚" title={tutorials.length ? 'Sin tutoriales en esta vista' : 'Sin tutoriales todavía'}
      description={tutorials.length
        ? 'Cambia el filtro para revisar los tutoriales existentes.'
        : 'Crea el primer tutorial para que aparezca en la sección «Tutoriales» de la app del ciudadano.'} />}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Tutoriales</Badge>
              <Text type="title">{form.id ? 'Editar tutorial' : 'Nuevo tutorial'}</Text>
              <Text type="small" themeColor="textSecondary">
                Este contenido aparecerá en el menú «Tutoriales» de la app del ciudadano.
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
            <Field icon="✏️" placeholder="Ej. Separa tus residuos en dos bolsas" maxLength={160}
              value={form.title} onChangeText={(title) => patch({ title })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Categoría</Text>
            <Chips values={TUTORIAL_CATEGORIES.map((category) => category.label)}
              value={tutorialCategory(form.category).label}
              onChange={(label) => {
                const match = TUTORIAL_CATEGORIES.find((category) => category.label === label);
                if (match) patch({ category: match.id });
              }} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Icono</Text>
            <Field icon={form.icon || '📘'} placeholder="📘" maxLength={8}
              value={form.icon} onChangeText={(icon) => patch({ icon })} editable={!saving} />
            <Chips values={TUTORIAL_ICON_OPTIONS} value={form.icon}
              onChange={(icon) => patch({ icon })} />
            <Text type="small" style={styles.hint}>Elige un emoji o escribe uno corto para acompañar el título.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Resumen</Text>
            <Field multiline icon="📝" placeholder="Una o dos líneas que expliquen de qué trata el tutorial…" maxLength={300}
              value={form.summary} onChangeText={(summary) => patch({ summary })} editable={!saving} />
            <Text type="small" style={styles.hint}>Máximo 300 caracteres. Se muestra en la tarjeta del tutorial.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Introducción (opcional)</Text>
            <Field multiline icon="💬" placeholder="Explica por qué es importante este hábito…" maxLength={2000}
              value={form.intro} onChangeText={(intro) => patch({ intro })} editable={!saving} />
            <Text type="small" style={styles.hint}>Máximo 2000 caracteres. Se muestra al abrir el tutorial.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Imagen del tutorial (opcional)</Text>
            {form.imageUrl ? <Image source={{ uri: form.imageUrl }} style={styles.preview}
              accessibilityLabel="Vista previa de la imagen del tutorial" resizeMode="cover" /> :
              <View style={styles.previewEmpty}>
                <Text style={styles.previewIcon}>🖼️</Text>
                <Text type="small" style={{ color: UI.muted }}>Sin imagen seleccionada</Text>
              </View>}
            <View style={styles.imageActions}>
              <AppButton compact variant="secondary" title={picking ? 'Abriendo galería…' : 'Elegir imagen'}
                loading={picking} disabled={saving} onPress={() => void pickImage()} />
              {form.imageUrl ? <AppButton compact variant="secondary" title="Quitar imagen"
                disabled={saving || picking} onPress={() => patch({ imageUrl: null })} /> : null}
            </View>
            <Field icon="🔗" placeholder="https://… (opcional)" autoCapitalize="none" autoCorrect={false}
              value={form.imageUrl && isRemoteImage(form.imageUrl) ? form.imageUrl : ''}
              onChangeText={(value) => patch({ imageUrl: value.trim() || null })} editable={!saving} />
            <Text type="small" style={styles.hint}>
              {localImage
                ? 'Imagen seleccionada desde este dispositivo. Se subirá al bucket tutoriales al guardar.'
                : 'Sube una imagen 16:9 o pega una URL pública de imagen. Se mostrará en la tarjeta y al abrir el tutorial.'}
            </Text>
          </View>

          <View style={styles.formRow}>
            <View style={{ flex: 1, minWidth: 0, gap: 9 }}>
              <Text type="smallBold" style={styles.formLabel}>Duración (minutos)</Text>
              <Field icon="⏱" placeholder="4" keyboardType="number-pad" maxLength={3}
                value={form.minutes} onChangeText={(minutes) => patch({ minutes: minutes.replace(/[^\d]/g, '') })} editable={!saving} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 9 }}>
              <Text type="smallBold" style={styles.formLabel}>Orden</Text>
              <Field icon="🔢" placeholder="1" keyboardType="number-pad" maxLength={4}
                value={form.order} onChangeText={(order) => patch({ order: order.replace(/[^\d]/g, '') })} editable={!saving} />
            </View>
          </View>
          <Text type="small" style={styles.hint}>Los tutoriales con número de orden menor aparecen primero en la app.</Text>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Pasos (uno por línea)</Text>
            <Field multiline icon="🪜" placeholder={'Ten dos bolsas: una para aprovechables y otra para no aprovechables.\nEnjuaga rápido los envases y déjalos secar.\nSaca cada bolsa el día que corresponde a tu zona.'}
              value={form.stepsText} onChangeText={(stepsText) => patch({ stepsText })} editable={!saving} />
            <Text type="small" style={styles.hint}>Escribe cada paso en una línea. Se numeran automáticamente en la app.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Consejos (opcional, uno por línea)</Text>
            <Field multiline icon="💡" placeholder={'No mezcles pilas ni medicamentos con los aprovechables.\nEnseña el hábito a los niños con colores distintos en cada tacho.'}
              value={form.tipsText} onChangeText={(tipsText) => patch({ tipsText })} editable={!saving} />
            <Text type="small" style={styles.hint}>Escribe cada consejo en una línea.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Estado</Text>
            <Chips values={['Publicado', 'Oculto']} value={form.active ? 'Publicado' : 'Oculto'}
              onChange={(value) => patch({ active: value === 'Publicado' })} />
            <Text type="small" style={styles.hint}>
              «Oculto» conserva el tutorial en el panel pero no lo muestra a los ciudadanos.
            </Text>
          </View>
        </ScrollView>

        <View style={styles.modalFooter}>
          <AppButton title={saving ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Publicar tutorial'}
            loading={saving} onPress={() => void submit()} />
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
  metaBox: { backgroundColor: UI.input, borderRadius: 12, padding: 11, gap: 5 },
  metaText: { color: UI.muted, fontSize: 11.5, lineHeight: 17, fontWeight: '600' },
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
  formRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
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

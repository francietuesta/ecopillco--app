import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, Notice, SectionTitle } from '@/components/ui/app-ui';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { useSession } from '@/lib/session';
import {
  CITIZEN_TUTORIALS, TUTORIAL_CATEGORIES, loadTutorialProgress, saveTutorialProgress,
  tutorialCategory,
} from '@/lib/tutorials';

const ALL = 'Todos';

/**
 * Sección de tutoriales del ciudadano: hábitos de convivencia, separación en
 * casa y cuidado de la calle. El progreso se guarda en el dispositivo.
 */
export default function TutorialsScreen() {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const [completed, setCompleted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(ALL);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadTutorialProgress(profile?.id).then((items) => {
      if (!active) return;
      setCompleted(items);
      setLoading(false);
    });
    return () => { active = false; };
  }, [profile?.id]);

  const total = CITIZEN_TUTORIALS.length;
  const done = CITIZEN_TUTORIALS.filter((tutorial) => completed.includes(tutorial.id)).length;
  const percent = Math.round((done / total) * 100);
  const progress = `${percent}%` as `${number}%`;

  const visible = filter === ALL
    ? CITIZEN_TUTORIALS
    : CITIZEN_TUTORIALS.filter((tutorial) => tutorialCategory(tutorial.category).label === filter);

  const tutorial = CITIZEN_TUTORIALS.find((item) => item.id === openId) ?? null;
  const isDone = (id: string) => completed.includes(id);

  const toggle = (id: string) => {
    const next = completed.includes(id) ? completed.filter((item) => item !== id) : [...completed, id];
    setCompleted(next);
    if (profile?.id) void saveTutorialProgress(profile.id, next);
  };

  const openNext = () => {
    const next = CITIZEN_TUTORIALS.find((item) => !completed.includes(item.id)) ?? CITIZEN_TUTORIALS[0];
    setOpenId(next.id);
  };

  const current = tutorial ? tutorialCategory(tutorial.category) : null;

  return <AppScreen title="Tutoriales" subtitle="Aprende a cuidar tu barrio">
    <Card style={styles.hero}>
      <View style={styles.heroRow}>
        <View style={styles.heroIcon}><Text style={styles.heroEmoji}>📚</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="subtitle" style={styles.heroTitle}>Hábitos que mejoran tu barrio</Text>
          <Text type="small" themeColor="textSecondary">
            Tutoriales cortos sobre separación, recolección y convivencia. Tu progreso se guarda en este dispositivo.
          </Text>
        </View>
      </View>

      <View style={styles.progressBox}>
        <View style={styles.progressHead}>
          <Text type="smallBold">{done} de {total} completados</Text>
          <Text type="small" themeColor="textSecondary">{percent}%</Text>
        </View>
        <View style={styles.progressTrack} accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: done }}>
          <View style={[styles.progressFill, { width: progress }]} />
        </View>
      </View>

      <AppButton icon={done === total ? '🔁' : '🎓'}
        title={done === total ? 'Repasar los tutoriales' : done ? 'Continuar aprendiendo' : 'Empezar el primer tutorial'}
        onPress={openNext} />
    </Card>

    <SectionTitle action={<Badge tone="gray">{visible.length}</Badge>}>Elige un tutorial</SectionTitle>
    <Chips values={[ALL, ...TUTORIAL_CATEGORIES.map((category) => category.label)]}
      value={filter} onChange={setFilter} />

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando tu progreso" />
      : visible.map((item) => {
        const category = tutorialCategory(item.category);
        const learned = isDone(item.id);
        return <Pressable key={item.id} accessibilityRole="button"
          accessibilityLabel={`Abrir tutorial: ${item.title}`}
          accessibilityHint={learned ? 'Marcado como aprendido' : `Duración ${item.minutes} minutos`}
          onPress={() => setOpenId(item.id)}
          style={({ pressed }) => [styles.tutorialCard, pressed && styles.pressed]}>
          <View style={[styles.tutorialIcon, { backgroundColor: `${category.color}16` }]}>
            <Text style={styles.tutorialEmoji}>{item.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={styles.tutorialTitle} numberOfLines={2}>{item.title}</Text>
            <Text type="small" themeColor="textSecondary" numberOfLines={2}>{item.summary}</Text>
            <View style={styles.metaRow}>
              <Text style={[styles.metaText, { color: category.color }]}>⏱ {item.minutes} min</Text>
              <View style={styles.metaDot} />
              <Text style={styles.metaText}>{category.icon} {category.label}</Text>
              {learned ? <Badge tone="green" dot>Aprendido</Badge> : null}
            </View>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>;
      })}

    <Text style={styles.footer}>Contenido de convivencia · Municipalidad Distrital de Pillcomarca</Text>

    <Modal visible={!!tutorial} transparent animationType="slide" statusBarTranslucent
      onRequestClose={() => setOpenId(null)}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar tutorial"
          style={StyleSheet.absoluteFill} onPress={() => setOpenId(null)} />
        {tutorial && current ? <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll}
            contentContainerStyle={styles.sheetContent}>
            <View style={styles.sheetHead}>
              <View style={[styles.sheetIcon, { backgroundColor: `${current.color}16` }]}>
                <Text style={styles.sheetEmoji}>{tutorial.icon}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <Badge tone="blue">{current.label} · {tutorial.minutes} min</Badge>
                <Text style={styles.sheetTitle}>{tutorial.title}</Text>
              </View>
            </View>

            <Text type="small" themeColor="textSecondary">{tutorial.summary}</Text>
            <View style={styles.introBox}>
              <Text style={styles.introText}>{tutorial.intro}</Text>
            </View>

            <SectionTitle>Paso a paso</SectionTitle>
            <View style={styles.steps}>
              {tutorial.steps.map((step, index) => <View key={step} style={styles.step}>
                <View style={[styles.stepNumber, { backgroundColor: `${current.color}18` }]}>
                  <Text style={[styles.stepNumberText, { color: current.color }]}>{index + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>)}
            </View>

            <SectionTitle>Consejos</SectionTitle>
            <View style={styles.tipsBox}>
              {tutorial.tips.map((tip) => <View key={tip} style={styles.tipRow}>
                <Text style={styles.tipEmoji}>💡</Text>
                <Text style={styles.tipText}>{tip}</Text>
              </View>)}
            </View>

            {isDone(tutorial.id) ? <Notice success>
              ¡Buen trabajo! Este tutorial está marcado como aprendido. Compártelo con tu familia y vecinos.
            </Notice> : null}

            <AppButton title={isDone(tutorial.id) ? 'Marcar como pendiente' : 'Marcar como aprendido'}
              icon={isDone(tutorial.id) ? '↺' : '✓'}
              variant={isDone(tutorial.id) ? 'outline' : 'primary'}
              onPress={() => toggle(tutorial.id)} />
            <AppButton title="Cerrar" variant="outline" onPress={() => setOpenId(null)} />
          </ScrollView>
        </View> : null}
      </View>
    </Modal>
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { gap: 14, backgroundColor: UI.tint, borderColor: UI.tintStrong },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.surface, alignItems: 'center', justifyContent: 'center', ...softShadow },
  heroEmoji: { fontSize: 24, lineHeight: 30 },
  heroTitle: { fontSize: 16, lineHeight: 22 },

  progressBox: { gap: 6 },
  progressHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: UI.surface, overflow: 'hidden', borderWidth: 1, borderColor: UI.tintStrong },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: UI.primary },

  tutorialCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface,
    borderRadius: 18, borderWidth: 1, borderColor: UI.border, padding: 13, ...cardShadow,
  },
  tutorialIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tutorialEmoji: { fontSize: 23, lineHeight: 29 },
  tutorialTitle: { color: UI.ink, fontSize: 14.5, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 },
  metaText: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: UI.border },
  chevron: { fontSize: 22, lineHeight: 26, color: UI.muted, fontWeight: '800' },

  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, lineHeight: 15, letterSpacing: 0.4, marginTop: 2 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '86%', backgroundColor: UI.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: UI.border, paddingTop: 8, ...cardShadow },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: UI.border, marginBottom: 6 },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { paddingHorizontal: 18, paddingBottom: 8, gap: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sheetEmoji: { fontSize: 27, lineHeight: 34 },
  sheetTitle: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3 },

  introBox: { backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  introText: { color: UI.primaryDark, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },

  steps: { gap: 9 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  stepNumber: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumberText: { fontSize: 11.5, lineHeight: 16, fontWeight: '800' },
  stepText: { flex: 1, minWidth: 0, color: UI.ink, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },

  tipsBox: { gap: 8, backgroundColor: UI.accentTint, borderRadius: 14, padding: 12 },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipEmoji: { fontSize: 14, lineHeight: 19 },
  tipText: { flex: 1, minWidth: 0, color: '#6B3F08', fontSize: 12, lineHeight: 17.5, fontWeight: '600' },

  pressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
});

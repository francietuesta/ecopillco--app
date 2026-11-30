import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { TourPreview } from '@/components/ui/tour-preview';
import { cardShadow, UI } from '@/constants/theme';
import { CITIZEN_TOUR_STEPS, markCitizenTourSeen } from '@/lib/citizen-tour';
import { useSession } from '@/lib/session';

/**
 * Guía de bienvenida del portal ciudadano.
 *
 * Se abre automáticamente la primera vez que la cuenta entra al inicio y
 * recorre cada sección de la app con una vista previa visual de la pantalla
 * real, además de la explicación. Puede omitirse y repetirse después desde
 * el menú ☰ → "Cómo funciona la app".
 */
export default function CitizenTourScreen() {
  const insets = useSafeAreaInsets();
  const { profile } = useSession();
  const [index, setIndex] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const total = CITIZEN_TOUR_STEPS.length;
  const step = CITIZEN_TOUR_STEPS[Math.min(index, total - 1)];
  const last = index >= total - 1;

  // Cada paso arranca desde arriba para que la vista previa quede a la vista.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [index]);

  const goTo = (next: number) => setIndex(Math.max(0, Math.min(next, total - 1)));
  const next = () => goTo(index + 1);
  const prev = () => goTo(index - 1);

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    if (profile?.id) await markCitizenTourSeen(profile.id);
    router.replace('/');
  };

  // Deslizar a los lados para avanzar o retroceder, como una presentación.
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 14
      && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx < -44) setIndex((current) => Math.min(current + 1, total - 1));
      else if (gesture.dx > 44) setIndex((current) => Math.max(current - 1, 0));
    },
  }), [total]);

  const progress = `${((index + 1) / total) * 100}%` as `${number}%`;

  return <View style={styles.screen}>
    <StatusBar style="light" />

    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={styles.brand}>EcoPillco.</Text>
          <Text style={styles.brandSub}>Guía rápida · Portal ciudadano</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Omitir la guía" hitSlop={8}
          disabled={finishing} onPress={() => void finish()}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
          <Text style={styles.skipText}>Omitir</Text>
        </Pressable>
      </View>

      <View style={styles.progressRow}>
        <View style={styles.progressTrack} accessibilityRole="progressbar"
          accessibilityValue={{ min: 1, max: total, now: index + 1 }}>
          <View style={[styles.progressFill, { width: progress }]} />
        </View>
        <Text style={styles.progressText}>{index + 1}/{total}</Text>
      </View>

      <View style={styles.dots}>
        {CITIZEN_TOUR_STEPS.map((item, i) => <Pressable key={item.key} accessibilityRole="button"
          accessibilityLabel={`Ir al paso ${i + 1}: ${item.title}`}
          accessibilityState={{ selected: i === index }} hitSlop={5}
          onPress={() => goTo(i)} style={styles.dotHit}>
          <View style={[styles.dot, i < index && styles.dotDone, i === index && styles.dotActive]} />
        </Pressable>)}
      </View>
    </View>

    <View style={styles.body} {...pan.panHandlers}>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content} bounces={false} keyboardShouldPersistTaps="handled">

        <Animated.View key={`head-${step.key}`} entering={FadeInDown.duration(320)}
          style={styles.stepHead}>
          <View style={styles.iconCircle}><Text style={styles.icon}>{step.icon}</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.kicker}>PASO {index + 1} DE {total}</Text>
            <Text style={styles.title} accessibilityLiveRegion="polite">{step.title}</Text>
          </View>
        </Animated.View>

        <Animated.View key={`preview-${step.key}`} entering={FadeInDown.duration(380).delay(60)}
          style={styles.visualBlock}>
          <View style={styles.previewTagRow}>
            <View style={styles.previewDot} />
            <Text style={styles.previewTag}>ASÍ SE VE EN LA APP</Text>
          </View>
          <TourPreview stepKey={step.key} />
        </Animated.View>

        <Animated.View key={`text-${step.key}`} entering={FadeInDown.duration(360).delay(120)}
          style={styles.stepCard}>
          <Text style={styles.description}>{step.description}</Text>

          <View style={styles.bullets}>
            {step.bullets.map((bullet) => <View key={bullet.text} style={styles.bullet}>
              <View style={styles.bulletIcon}><Text style={styles.bulletEmoji}>{bullet.icon}</Text></View>
              <Text style={styles.bulletText}>{bullet.text}</Text>
            </View>)}
          </View>
        </Animated.View>

        <Text style={styles.swipeHint}>
          {last ? 'Toca Comenzar para abrir tu inicio.' : 'Desliza o toca Siguiente para continuar.'}
        </Text>
      </ScrollView>
    </View>

    <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      {index > 0 ? <View style={styles.footerItem}>
        <AppButton title="Anterior" variant="outline" disabled={finishing} onPress={prev} />
      </View> : null}
      <View style={styles.footerMain}>
        <AppButton title={last ? 'Comenzar' : 'Siguiente'} loading={finishing}
          icon={last ? '🚀' : '→'} onPress={last ? () => void finish() : next} />
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },

  header: { backgroundColor: UI.primary, paddingHorizontal: 18, paddingBottom: 14, gap: 12, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, ...cardShadow },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: '#FFFFFF', fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4 },
  brandSub: { color: 'rgba(255,255,255,0.82)', fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  skip: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7, minHeight: 34, justifyContent: 'center' },
  skipText: { color: '#FFFFFF', fontSize: 12.5, lineHeight: 17, fontWeight: '800' },

  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: '#FFFFFF' },
  progressText: { color: 'rgba(255,255,255,0.9)', fontSize: 11.5, lineHeight: 16, fontWeight: '800' },

  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  dotHit: { paddingVertical: 4, paddingHorizontal: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotDone: { backgroundColor: 'rgba(255,255,255,0.72)' },
  dotActive: { width: 18, backgroundColor: '#FFFFFF' },

  body: { flex: 1 },
  content: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12, gap: 12 },

  visualBlock: { gap: 7 },
  previewTagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  previewDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: UI.primary },
  previewTag: { color: UI.muted, fontSize: 9.5, lineHeight: 13, fontWeight: '800', letterSpacing: 1.1 },

  stepCard: { backgroundColor: UI.surface, borderRadius: 22, borderWidth: 1, borderColor: UI.border, padding: 16, gap: 9, ...cardShadow },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 2 },
  iconCircle: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 23, lineHeight: 29 },

  kicker: { color: UI.primary, fontSize: 9.5, lineHeight: 13, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3 },
  description: { color: UI.muted, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },

  bullets: { gap: 9, marginTop: 1, backgroundColor: UI.input, borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 11 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  bulletIcon: { width: 26, height: 26, borderRadius: 8, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  bulletEmoji: { fontSize: 13, lineHeight: 18 },
  bulletText: { flex: 1, minWidth: 0, color: UI.ink, fontSize: 12, lineHeight: 17, fontWeight: '600', paddingTop: 4 },

  swipeHint: { textAlign: 'center', color: '#8A9CB3', fontSize: 11, lineHeight: 16, fontWeight: '600' },

  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 12, backgroundColor: UI.surface, borderTopWidth: 1, borderTopColor: UI.border },
  footerItem: { flex: 1 },
  footerMain: { flex: 1.6 },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

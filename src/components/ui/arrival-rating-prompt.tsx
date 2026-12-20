import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Notice } from '@/components/ui/app-ui';
import { UI, cardShadow } from '@/constants/theme';
import { arrivalTo } from '@/lib/georeferencing';
import { homeCoordinate, homeRoute, loadHomeAddress, subscribeHomeAddress, type HomeAddress } from '@/lib/home-address';
import { useSimulationFleet } from '@/lib/simulation';
import { useSession } from '@/lib/session';
import { submitServiceRating } from '@/lib/service-ratings';

/**
 * Calificación automática tras la salida del camión.
 *
 * Cuando el camión de la ruta del domicilio pasa por el punto de recolección,
 * se abre el aviso «¿Cómo fue la recolección?» 1 minuto y 5 minutos después de
 * que se fue, siempre que la app esté abierta. Si está bloqueada, las
 * notificaciones locales programadas en `local-truck-alerts.ts` muestran el
 * mismo aviso en la pantalla de bloqueo.
 */

const COOLDOWN_MS = 30 * 60 * 1000;
const FIRST_PROMPT_DELAY_MS = 60_000;
const SECOND_PROMPT_DELAY_MS = 5 * 60_000;
const ratingLabels = ['Selecciona tu valoración', 'Necesita mejorar', 'Regular', 'Bueno', 'Muy bueno', 'Excelente'];
const promptKey = (userId: string, routeId: string) => `ecopillco:calificar-llegada:${userId}:${routeId}`;

type PromptState = {
  departedAt: number;
  prompted1At?: number;
  prompted5At?: number;
  ratedAt?: number;
};

async function readPromptState(userId: string, routeId: string): Promise<PromptState | null> {
  try {
    const raw = await AsyncStorage.getItem(promptKey(userId, routeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PromptState> | number;
    if (typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0) return { departedAt: parsed };
    if (!parsed || typeof parsed !== 'object') return null;
    const departedAt = Number(parsed.departedAt);
    if (!Number.isFinite(departedAt) || departedAt <= 0) return null;
    return {
      departedAt,
      prompted1At: Number.isFinite(Number(parsed.prompted1At)) ? Number(parsed.prompted1At) : undefined,
      prompted5At: Number.isFinite(Number(parsed.prompted5At)) ? Number(parsed.prompted5At) : undefined,
      ratedAt: Number.isFinite(Number(parsed.ratedAt)) ? Number(parsed.ratedAt) : undefined,
    };
  } catch {
    return null;
  }
}

async function writePromptState(userId: string, routeId: string, state: PromptState): Promise<void> {
  try {
    await AsyncStorage.setItem(promptKey(userId, routeId), JSON.stringify(state));
  } catch {
    // Sin almacenamiento el aviso en pantalla igual funciona en esta sesión.
  }
}

export function ArrivalRatingPrompt() {
  const { profile } = useSession();
  const fleet = useSimulationFleet();
  const pathname = usePathname();
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [tick, setTick] = useState(0);
  const wasPassed = useRef<Record<string, boolean>>({});
  const prompting = useRef(false);
  const openRef = useRef(false);
  const pathnameRef = useRef(pathname);
  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);
  useEffect(() => { openRef.current = open; }, [open]);

  useEffect(() => {
    let active = true;
    if (!profile || profile.role !== 'ciudadano') {
      void Promise.resolve().then(() => { if (active) setHome(null); });
      return () => { active = false; };
    }
    void loadHomeAddress(profile.id).then((next) => { if (active) setHome(next); });
    const unsubscribe = subscribeHomeAddress((userId, next) => {
      if (active && userId === profile.id) setHome(next);
    });
    return () => { active = false; unsubscribe(); };
  }, [profile]);

  // Mantiene el control de tiempos activo aunque la simulación haya terminado
  // y comprueba los avisos pendientes al volver del bloqueo del teléfono.
  useEffect(() => {
    if (!profile || profile.role !== 'ciudadano' || !home) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setTick((value) => value + 1);
    });
    const interval = setInterval(() => { setTick((value) => value + 1); }, 5_000);
    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [home, profile]);

  const recordDeparture = useCallback(async (userId: string, routeId: string) => {
    const now = Date.now();
    try {
      const existing = await readPromptState(userId, routeId);
      if (existing && now - existing.departedAt < COOLDOWN_MS) return;
      await writePromptState(userId, routeId, { departedAt: now });
    } catch {
      // Sin almacenamiento el aviso se intenta en la siguiente vuelta.
    }
  }, []);

  const showPrompt = useCallback(() => {
    setRating(0);
    setComment('');
    setError('');
    setSuccess(false);
    setOpen(true);
  }, []);

  const checkDuePrompt = useCallback(async (userId: string, routeId: string) => {
    if (prompting.current || openRef.current) return;
    const state = await readPromptState(userId, routeId);
    if (!state) return;
    const now = Date.now();
    if (state.ratedAt && state.ratedAt >= state.departedAt) return;

    let stage: '1min' | '5min' | null = null;
    if (!state.prompted5At && now - state.departedAt >= SECOND_PROMPT_DELAY_MS) stage = '5min';
    else if (!state.prompted1At && now - state.departedAt >= FIRST_PROMPT_DELAY_MS) stage = '1min';
    if (!stage) return;

    const next: PromptState = { ...state };
    if (stage === '5min') {
      if (!next.prompted1At) next.prompted1At = now;
      next.prompted5At = now;
    } else {
      next.prompted1At = now;
    }

    // Si ya está en la pantalla de calificación, no se abre un modal encima.
    if (pathnameRef.current === '/rating') {
      await writePromptState(userId, routeId, next);
      return;
    }

    prompting.current = true;
    try {
      await writePromptState(userId, routeId, next);
      showPrompt();
    } finally {
      prompting.current = false;
    }
  }, [showPrompt]);

  useEffect(() => {
    if (!profile || profile.role !== 'ciudadano' || !home) return;
    const vehicle = fleet.find((item) => item.routeId === home.routeId);
    if (vehicle) {
      const arrival = arrivalTo(vehicle, homeCoordinate(home));
      const key = `${profile.id}:${home.routeId}`;
      const previous = wasPassed.current[key];
      wasPassed.current[key] = arrival.passed;
      // Registra el instante de salida solo en la transición de "en camino" a "ya pasó".
      if (previous === false && arrival.passed) void recordDeparture(profile.id, home.routeId);
    }
    void checkDuePrompt(profile.id, home.routeId);
  }, [checkDuePrompt, fleet, home, profile, recordDeparture, tick]);

  if (!profile || profile.role !== 'ciudadano') return null;
  const close = () => { if (!busy) setOpen(false); };
  const submit = async () => {
    if (!rating) { setError('Selecciona de 1 a 5 estrellas para continuar.'); return; }
    setBusy(true);
    setError('');
    try {
      await submitServiceRating({
        rating,
        comment,
        profileId: profile.id,
        profileName: profile.name,
      });
      if (home) {
        const state = await readPromptState(profile.id, home.routeId);
        if (state) await writePromptState(profile.id, home.routeId, { ...state, ratedAt: Date.now() });
      }
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : 'No se pudo guardar tu calificación. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const route = home ? homeRoute(home) : null;

  return <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar calificación"
        style={StyleSheet.absoluteFill} onPress={close} />
      <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar calificación" hitSlop={8}
          onPress={close} style={styles.closeButton}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>

        {success ? <>
          <View style={styles.iconWrap}><Text style={styles.icon}>🎉</Text></View>
          <Badge tone="green" dot>Calificación recibida</Badge>
          <Text type="title" style={styles.center}>¡Gracias por{'\n'}participar!</Text>
          <Text type="small" themeColor="textSecondary" style={styles.center}>
            Tu opinión nos ayuda a mejorar la recolección para todo el distrito.
          </Text>
          <View style={styles.starsSummary}>
            {[1, 2, 3, 4, 5].map((n) => <Text key={n}
              style={[styles.summaryStar, { color: n <= rating ? '#F28A1E' : '#DCE4F0' }]}>
              {n <= rating ? '★' : '☆'}
            </Text>)}
          </View>
          <AppButton title="Listo" onPress={() => setOpen(false)} />
        </> : <>
          <View style={styles.iconWrap}><Text style={styles.icon}>⭐</Text></View>
          <Badge tone="green" dot>El camión ya pasó por tu domicilio</Badge>
          <Text type="title" style={styles.center}>¿Cómo fue{'\n'}la recolección?</Text>
          <Text type="small" themeColor="textSecondary" style={styles.center}>
            {route ? `${route.name} · ${route.truck} llegó a tu punto de recolección.` : 'El camión llegó a tu punto de recolección.'}
            {' '}Califica el servicio.
          </Text>

          <View accessibilityRole="radiogroup" style={styles.stars}>
            {[1, 2, 3, 4, 5].map((n) => <Pressable key={n} accessibilityRole="radio"
              accessibilityLabel={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
              accessibilityState={{ checked: n === rating }} aria-checked={n === rating} disabled={busy}
              onPress={() => { setRating(n); setError(''); }}
              style={({ pressed }) => [styles.starButton, n <= rating && styles.starButtonActive, pressed && { opacity: 0.8 }]}>
              <Text style={[styles.star, { color: n <= rating ? '#FFFFFF' : '#A9B8CA' }]}>{n <= rating ? '★' : '☆'}</Text>
            </Pressable>)}
          </View>
          <Badge tone={rating ? 'green' : 'gray'} dot>{ratingLabels[rating]}</Badge>

          <View style={styles.commentBox}>
            <View style={styles.commentHead}>
              <Text type="smallBold">Cuéntanos más</Text>
              <Text style={styles.optional}>Opcional</Text>
            </View>
            <TextInput accessibilityLabel="Comentario" placeholder="Escribe aquí tu opinión…"
              placeholderTextColor="#8CA0B8" multiline maxLength={200} value={comment}
              onChangeText={setComment} editable={!busy} style={styles.input} />
            <Text type="small" themeColor="textSecondary" style={styles.counter}>{comment.length}/200 caracteres</Text>
          </View>

          {error ? <Notice error>{error}</Notice> : null}
          <AppButton icon="→" title="Enviar calificación" loading={busy} onPress={() => void submit()} />
          <Pressable accessibilityRole="button" accessibilityLabel="Calificar más tarde"
            disabled={busy} onPress={close} style={({ pressed }) => [styles.later, pressed && { opacity: 0.7 }]}>
            <Text type="smallBold" style={styles.laterText}>Ahora no</Text>
          </Pressable>
        </>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(17,24,39,0.45)', alignItems: 'center',
    justifyContent: 'center', padding: 18,
  },
  card: {
    width: '100%', maxWidth: 420, backgroundColor: UI.surface, borderRadius: 24,
    borderWidth: 1, borderColor: UI.border, padding: 20, gap: 11, ...cardShadow,
  },
  closeButton: {
    position: 'absolute', top: 12, right: 12, zIndex: 2, width: 32, height: 32,
    borderRadius: 16, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border,
    alignItems: 'center', justifyContent: 'center',
  },
  closeText: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: UI.muted },
  iconWrap: {
    alignSelf: 'center', width: 62, height: 62, borderRadius: 21,
    backgroundColor: '#FEF0DE', alignItems: 'center', justifyContent: 'center',
  },
  icon: { fontSize: 32, lineHeight: 40 },
  center: { textAlign: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  starButton: {
    width: 46, height: 50, borderRadius: 15, borderWidth: 1.5, borderColor: UI.border,
    backgroundColor: UI.input, alignItems: 'center', justifyContent: 'center',
  },
  starButtonActive: { backgroundColor: '#F28A1E', borderColor: '#F28A1E' },
  star: { fontSize: 26, lineHeight: 34 },
  commentBox: { gap: 6 },
  commentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optional: {
    color: UI.muted, fontSize: 11, fontWeight: '700', backgroundColor: UI.input,
    borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3,
  },
  input: {
    minHeight: 70, borderRadius: 14, borderWidth: 1, borderColor: UI.border,
    backgroundColor: UI.input, paddingHorizontal: 12, paddingVertical: 10,
    color: UI.ink, fontSize: 14, lineHeight: 20, textAlignVertical: 'top',
  },
  counter: { fontSize: 11, textAlign: 'right' },
  later: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 10 },
  laterText: { color: UI.muted },
  starsSummary: { flexDirection: 'row', gap: 4 },
  summaryStar: { fontSize: 26, lineHeight: 32 },
});

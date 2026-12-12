import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { UI } from '@/constants/theme';

const ratingLabels = ['Selecciona tu valoración', 'Necesita mejorar', 'Regular', 'Bueno', 'Muy bueno', 'Excelente'];

export default function RatingScreen() {
  const { profile } = useSession();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const submit = async () => {
    if (!rating) { setError('Selecciona de 1 a 5 estrellas para continuar.'); return; }
    setBusy(true); setError('');
    try {
      const payload: Record<string, unknown> = {
        estrellas: rating,
        comentario: comment.trim(),
        usuario_id: profile?.id ?? null,
        nombre: profile?.name || null,
        created_at: new Date().toISOString(),
      };
      let { error: insertError } = await supabase.from('calificaciones').insert(payload);
      // Instalaciones sin las columnas nuevas: se guarda al menos la nota.
      if (insertError && /usuario_id|nombre|column/i.test(`${insertError.message} ${insertError.details || ''}`)) {
        delete payload.usuario_id;
        delete payload.nombre;
        ({ error: insertError } = await supabase.from('calificaciones').insert(payload));
      }
      if (insertError) {
        if (insertError.code === '42P01' || insertError.code === 'PGRST205' || /relation .*calificaciones/i.test(insertError.message)) {
          throw new Error('La administración debe habilitar la tabla de calificaciones en Supabase.');
        }
        throw insertError;
      }
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error && caught.message
        ? caught.message
        : 'No se pudo guardar tu calificación. Tu comentario sigue aquí para que puedas reintentar.');
    }
    finally { setBusy(false); }
  };

  if (success) {
    return <AppScreen title="Tu opinión cuenta" subtitle="Mejoremos juntos la recolección">
      <Card style={styles.success}>
        <View style={styles.successIcon}><Text style={styles.successEmoji}>🎉</Text></View>
        <Badge tone="green" dot>Calificación recibida</Badge>
        <Text type="title" style={styles.center}>¡Gracias por{'\n'}participar!</Text>
        <Text themeColor="textSecondary" style={styles.center}>Tu opinión nos ayuda a construir un mejor servicio para todo el distrito.</Text>
        <View style={styles.successStars}>{[1, 2, 3, 4, 5].map((n) => <Text key={n} style={[styles.successStar, { color: n <= rating ? '#F28A1E' : '#DCE4F0' }]}>{n <= rating ? '★' : '☆'}</Text>)}</View>
        <AppButton title="Enviar otra opinión" variant="secondary" onPress={() => { setSuccess(false); setRating(0); setComment(''); }} />
      </Card>
    </AppScreen>;
  }

  return <AppScreen title="Tu opinión cuenta" subtitle="Mejoremos juntos la recolección">
    <Card style={styles.ratingCard}>
      <View style={styles.iconWrap}><Text style={styles.icon}>⭐</Text></View>
      <Text type="title" style={styles.center}>¿Cómo fue{'\n'}la recolección?</Text>
      <Text themeColor="textSecondary" type="small" style={styles.center}>Valora el servicio que recibiste en tu zona.</Text>
      <View accessibilityRole="radiogroup" style={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`}
          accessibilityState={{ checked: n === rating }} aria-checked={n === rating} disabled={busy}
          onPress={() => { setRating(n); setError(''); }}
          style={({ pressed }) => [styles.starButton, n <= rating && styles.starButtonActive, pressed && { opacity: 0.8 }]}>
          <Text style={[styles.star, { color: n <= rating ? '#FFFFFF' : '#A9B8CA' }]}>{n <= rating ? '★' : '☆'}</Text>
        </Pressable>)}
      </View>
      <Badge tone={rating ? 'green' : 'gray'} dot>{ratingLabels[rating]}</Badge>
    </Card>

    <Card>
      <View style={styles.commentHead}>
        <Text type="subtitle">Cuéntanos más</Text>
        <Text style={styles.optional}>Opcional</Text>
      </View>
      <Text type="small" themeColor="textSecondary">Tu comentario ayuda a mejorar el servicio en tu barrio.</Text>
      <Field label="Comentario" placeholder="Escribe aquí tu opinión…" multiline maxLength={200}
        value={comment} onChangeText={setComment} editable={!busy} />
      <Text type="small" themeColor="textSecondary" style={styles.counter}>{comment.length}/200 caracteres</Text>
      {error ? <Notice error>{error}</Notice> : null}
      <AppButton icon="→" title="Enviar calificación" loading={busy} onPress={() => void submit()} />
    </Card>
  </AppScreen>;
}

const styles = StyleSheet.create({
  ratingCard: { alignItems: 'center', paddingVertical: 26, gap: 10 },
  iconWrap: { width: 66, height: 66, borderRadius: 22, backgroundColor: '#FEF0DE', alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 34, lineHeight: 42 },
  center: { textAlign: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  starButton: { width: 50, height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: UI.border, backgroundColor: UI.input, alignItems: 'center', justifyContent: 'center' },
  starButtonActive: { backgroundColor: '#F28A1E', borderColor: '#F28A1E' },
  star: { fontSize: 28, lineHeight: 36 },
  commentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  optional: { color: UI.muted, fontSize: 11, fontWeight: '700', backgroundColor: UI.input, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  counter: { fontSize: 11, textAlign: 'right' },
  success: { alignItems: 'center', paddingVertical: 28, gap: 12 },
  successIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  successEmoji: { fontSize: 36, lineHeight: 44 },
  successStars: { flexDirection: 'row', gap: 4 },
  successStar: { fontSize: 26, lineHeight: 32 },
});

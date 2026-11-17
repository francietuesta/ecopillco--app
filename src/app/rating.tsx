import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { supabase } from '@/lib/supabase';
import { UI } from '@/constants/theme';

export default function RatingScreen() {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const submit = async () => {
    if (!rating) { setError('Selecciona de 1 a 5 estrellas para continuar.'); return; }
    setBusy(true); setError('');
    try {
      const { error } = await supabase.from('calificaciones').insert({ estrellas: rating, comentario: comment.trim(), created_at: new Date().toISOString() });
      if (error) throw error;
      setSuccess(true);
    } catch { setError('No se pudo guardar tu calificación. Tu comentario sigue aquí para que puedas reintentar.'); }
    finally { setBusy(false); }
  };
  return <AppScreen title="Tu opinión cuenta" subtitle="Mejoremos juntos la recolección">
    {success ? <Card><Badge>✓ Calificación recibida</Badge><Text type="title">¡Gracias por participar!</Text><Text themeColor="textSecondary">Tu opinión nos ayuda a construir un mejor servicio.</Text><AppButton secondary title="Enviar otra opinión" onPress={() => { setSuccess(false); setRating(0); setComment(''); }} /></Card> : <>
      <Card style={{ alignItems: 'center', paddingVertical: 28 }}><Text style={styles.symbol}>☆</Text><Text type="title" style={{ textAlign: 'center' }}>¿Cómo fue{ '\n' }la recolección?</Text><Text themeColor="textSecondary" type="small" style={{ textAlign: 'center' }}>Valora el servicio que recibiste en tu zona.</Text>
        <View style={styles.stars}>{[1, 2, 3, 4, 5].map((n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} ${n === 1 ? 'estrella' : 'estrellas'}`} accessibilityState={{ selected: n === rating }} disabled={busy} onPress={() => { setRating(n); setError(''); }} style={styles.starButton}>
          <Text style={[styles.star, { color: n <= rating ? UI.primary : '#D1D5DB' }]}>{n <= rating ? '★' : '☆'}</Text></Pressable>)}</View>
        <Badge tone={rating ? 'green' : 'gray'}>{['Selecciona tu valoración', 'Necesita mejorar', 'Regular', 'Bueno', 'Muy bueno', 'Excelente'][rating]}</Badge>
      </Card>
      <Card><Field label="¿Quieres contarnos algo más?" placeholder="Tu comentario es opcional…" multiline maxLength={200} value={comment} onChangeText={setComment} editable={!busy} /><Text type="small" themeColor="textSecondary" style={{ textAlign: 'right' }}>{comment.length}/200</Text>
        {error ? <Notice error>{error}</Notice> : null}<AppButton title="Enviar calificación" loading={busy} onPress={() => void submit()} />
      </Card>
    </>}
  </AppScreen>;
}
const styles = StyleSheet.create({
  symbol: { fontSize: 52, lineHeight: 60, color: UI.primary },
  stars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  starButton: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  star: { fontSize: 36, lineHeight: 44 },
});

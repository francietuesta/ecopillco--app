import React, { useState } from 'react';
import { StyleSheet, View, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function RatingScreen() {
  const [rating, setRating] = useState(5);
  const [comentario, setComentario] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      Alert.alert('¡Gracias!', 'Tu calificación ha sido enviada al municipio.');
      router.back();
    }, 1000);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Califica el servicio</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.content}>
          <ThemedText type="title" style={styles.centerText}>¿Cómo fue el servicio de recolección?</ThemedText>
          <ThemedText type="small" style={[styles.centerText, styles.opacity]}>
            Califica al conductor y ayúdanos a mejorar.
          </ThemedText>

          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity key={star} onPress={() => setRating(star)}>
                <ThemedText style={styles.star}>{star <= rating ? '★' : '☆'}</ThemedText>
              </TouchableOpacity>
            ))}
          </View>
          <ThemedText style={styles.ratingLabel}>
            {rating === 5 ? 'Excelente' : rating === 4 ? 'Muy Bueno' : rating === 3 ? 'Bueno' : rating === 2 ? 'Regular' : 'Malo'}
          </ThemedText>

          <TextInput
            style={styles.input}
            placeholder="Cuéntanos tu experiencia (opcional)..."
            placeholderTextColor="#888"
            value={comentario}
            onChangeText={setComentario}
            multiline
          />

          <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
            <ThemedText style={styles.buttonText}>{loading ? 'Enviando...' : 'Enviar calificación'}</ThemedText>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  content: {
    flex: 1,
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    maxWidth: 400,
    alignSelf: 'center',
    width: '100%',
  },
  centerText: {
    textAlign: 'center',
  },
  opacity: {
    opacity: 0.7,
  },
  starsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginVertical: Spacing.two,
  },
  star: {
    fontSize: 40,
    color: '#ffc107',
  },
  ratingLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2e7d32',
  },
  input: {
    width: '100%',
    height: 120,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: Spacing.three,
    textAlignVertical: 'top',
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#000',
  },
  button: {
    width: '100%',
    height: 50,
    backgroundColor: '#2e7d32',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginTop: Spacing.two,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

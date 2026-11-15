import React from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function ScheduleScreen() {
  const cronograma = [
    { zona: 'Pillcomarca Centro', dias: 'Lunes, Miércoles, Viernes', hora: '08:00 AM - 12:00 PM', tipo: 'Orgánicos e Inorgánicos' },
    { zona: 'Zona Norte (Kotosh / Paucarbamba)', dias: 'Martes, Jueves, Sábados', hora: '09:00 AM - 01:00 PM', tipo: 'Reciclaje Selectivo' },
    { zona: 'Zona Sur (Marabamba)', dias: 'Lunes y Jueves', hora: '02:00 PM - 05:00 PM', tipo: 'Residuos Generales' },
  ];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Cronograma Distrital Pillcomarca</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ThemedText type="title">Horarios de Recojo</ThemedText>
          <ThemedText type="small" style={styles.opacity}>
            Consulte los días y horas de paso del servicio de recolección para cada zona específica.
          </ThemedText>

          {cronograma.map((item, index) => (
            <ThemedView key={index} type="backgroundElement" style={styles.card}>
              <ThemedText type="smallBold" style={styles.zone}>{item.zona}</ThemedText>
              <ThemedText type="subtitle">📅 {item.dias}</ThemedText>
              <ThemedText type="small">⏰ Horario: {item.hora}</ThemedText>
              <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>Tipo: {item.tipo}</ThemedText>
            </ThemedView>
          ))}
        </ScrollView>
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
  scrollContent: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  opacity: {
    opacity: 0.7,
  },
  card: {
    padding: Spacing.four,
    borderRadius: 12,
    gap: Spacing.two,
  },
  zone: {
    color: '#1976d2',
  },
});

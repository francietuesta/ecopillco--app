import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function NewsScreen() {
  const [selectedFilter, setSelectedFilter] = useState('Todas');

  const filters = ['Todas', 'Noticias', 'Campañas', 'Avisos'];

  const newsList = [
    {
      id: 1,
      titulo: 'Nueva planta de valorización de residuos orgánicos inicia operaciones',
      categoria: 'Noticias',
      descripcion: 'El municipio de Pillcomarca inaugura moderna planta procesadora de compost para transformar residuos domiciliarios en abono para parques.',
      fecha: '15 May 2026',
    },
    {
      id: 2,
      titulo: '¡Juntos mantenemos Pillcomarca limpio y verde!',
      categoria: 'Campañas',
      descripcion: 'Únete este sábado a la gran jornada de recolección de botellas plásticas y cartón en tu sector. ¡Habrán sorpresas y cupones de descuento!',
      fecha: '12 May 2026',
    },
    {
      id: 3,
      titulo: 'Horario especial de recolección de residuos por Feriado Patronal',
      categoria: 'Avisos',
      descripcion: 'Se comunica a los vecinos que el servicio de recolección nocturna se adelantará a las 18:00 horas durante los días festivos.',
      fecha: '10 May 2026',
    },
    {
      id: 4,
      titulo: 'Capacitación vecinal en segregación en la fuente',
      categoria: 'Noticias',
      descripcion: 'Talleres gratuitos dirigidos a juntas vecinales sobre cómo separar correctamente residuos orgánicos, reciclables y no aprovechables.',
      fecha: '05 May 2026',
    },
  ];

  const filteredNews = newsList.filter((item) => {
    return selectedFilter === 'Todas' || item.categoria === selectedFilter;
  });

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Novedades Municipales</ThemedText>
          <TouchableOpacity onPress={() => router.push('/citizen-map')} style={styles.mapBtn}>
            <ThemedText style={styles.mapBtnText}>🗺️ Alertas</ThemedText>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {filters.map((filter) => (
            <TouchableOpacity
              key={filter}
              style={[styles.filterChip, selectedFilter === filter && styles.filterChipActive]}
              onPress={() => setSelectedFilter(filter)}>
              <ThemedText style={[styles.filterText, selectedFilter === filter && styles.filterTextActive]}>
                {filter}
              </ThemedText>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {filteredNews.map((item) => (
            <ThemedView key={item.id} type="backgroundElement" style={styles.card}>
              <View style={styles.cardHeader}>
                <ThemedText
                  type="smallBold"
                  style={[
                    styles.badge,
                    item.categoria === 'Campañas'
                      ? styles.badgeCampana
                      : item.categoria === 'Avisos'
                      ? styles.badgeAviso
                      : styles.badgeNoticia,
                  ]}>
                  {item.categoria}
                </ThemedText>
                <ThemedText type="small" style={styles.date}>📅 {item.fecha}</ThemedText>
              </View>
              <ThemedText type="subtitle" style={styles.title}>{item.titulo}</ThemedText>
              <ThemedText type="small" style={styles.description}>{item.descripcion}</ThemedText>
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
    backgroundColor: '#f5f7f6',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  mapBtn: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: 8,
  },
  mapBtnText: {
    color: '#2e7d32',
    fontWeight: '600',
  },
  filterScroll: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  filterChip: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.one,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterChipActive: {
    backgroundColor: '#2e7d32',
  },
  filterText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '600',
  },
  filterTextActive: {
    color: '#fff',
  },
  scrollContent: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.four,
    borderRadius: 12,
    gap: Spacing.two,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    color: '#fff',
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: 'hidden',
    fontSize: 12,
    fontWeight: 'bold',
  },
  badgeNoticia: {
    backgroundColor: '#2e7d32',
  },
  badgeCampana: {
    backgroundColor: '#00796b',
  },
  badgeAviso: {
    backgroundColor: '#e65100',
  },
  date: {
    color: '#666',
  },
  title: {
    color: '#1b5e20',
  },
  description: {
    color: '#444',
    lineHeight: 20,
  },
});

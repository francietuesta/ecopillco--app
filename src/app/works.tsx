import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function WorksScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('Todas');

  const filters = ['Todas', 'Pistas y veredas', 'Parques', 'Limpieza'];

  const worksList = [
    {
      id: 1,
      titulo: 'Pavimentación de Av. Los Laureles',
      categoria: 'Pistas y veredas',
      descripcion: 'Renovación completa de pistas, badenes y nuevas veredas peatonales para mejorar la accesibilidad.',
      ubicacion: 'Sector 3, Pillcomarca',
      fecha: 'Mayo 2026',
    },
    {
      id: 2,
      titulo: 'Parque Ecológico San Juan',
      categoria: 'Parques',
      descripcion: 'Creación de áreas verdes, plantación de árboles nativos y instalación de tachos segregados.',
      ubicacion: 'Urbanización Las Palmeras',
      fecha: 'Abril 2026',
    },
    {
      id: 3,
      titulo: 'Planta de Valorización de Residuos Orgánicos',
      categoria: 'Limpieza',
      descripcion: 'Implementación de nueva planta moderna para procesamiento de compost y abono municipal.',
      ubicacion: 'Zona Industrial Pillco',
      fecha: 'Marzo 2026',
    },
    {
      id: 4,
      titulo: 'Mantenimiento Vial Jr. Huánuco',
      categoria: 'Pistas y veredas',
      descripcion: ' Bacheo y señalización horizontal para seguridad de vecinos y transporte público.',
      ubicacion: 'Centro de Pillcomarca',
      fecha: 'Febrero 2026',
    },
  ];

  const filteredWorks = worksList.filter((item) => {
    const matchesSearch =
      item.titulo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.descripcion.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.ubicacion.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = selectedFilter === 'Todas' || item.categoria === selectedFilter;
    return matchesSearch && matchesFilter;
  });

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Obras Municipales - EcoPillco</ThemedText>
          <TouchableOpacity onPress={() => router.push('/citizen-map')} style={styles.mapBtn}>
            <ThemedText style={styles.mapBtnText}>🗺️ Mapa</ThemedText>
          </TouchableOpacity>
        </View>

        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar obras por nombre, zona..."
            placeholderTextColor="#888"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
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
          {filteredWorks.length === 0 ? (
            <ThemedText style={styles.emptyText}>No se encontraron obras con los criterios seleccionados.</ThemedText>
          ) : (
            filteredWorks.map((obra) => (
              <ThemedView key={obra.id} type="backgroundElement" style={styles.card}>
                <View style={styles.cardHeader}>
                  <ThemedText type="smallBold" style={styles.badge}>{obra.categoria}</ThemedText>
                  <ThemedText type="small" style={styles.date}>{obra.fecha}</ThemedText>
                </View>
                <ThemedText type="subtitle" style={styles.title}>{obra.titulo}</ThemedText>
                <ThemedText type="small" style={styles.description}>{obra.descripcion}</ThemedText>
                <ThemedText type="small" style={styles.location}>📍 {obra.ubicacion}</ThemedText>
              </ThemedView>
            ))
          )}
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
  searchContainer: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    backgroundColor: '#fff',
  },
  searchInput: {
    height: 44,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: Spacing.three,
    backgroundColor: '#f9f9f9',
    fontSize: 15,
    color: '#000',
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
    paddingHorizontal: Spacing.three,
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
    backgroundColor: '#2e7d32',
    color: '#fff',
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: 'hidden',
    fontSize: 12,
    fontWeight: 'bold',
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
  location: {
    color: '#555',
    fontWeight: '500',
    marginTop: 4,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: Spacing.five,
    color: '#666',
  },
});

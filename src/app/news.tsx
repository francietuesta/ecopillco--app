import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function NewsAndWorksScreen() {
  const [activeTab, setActiveTab] = useState<'obras' | 'novedades' | 'promociones'>('obras');

  const obras = [
    { id: 1, titulo: 'Mejoramiento de la Av. Los Álamos', categoria: 'Pistas y Veredas', fecha: 'Abr 2024', zona: 'San Isidro' },
    { id: 2, titulo: 'Parque El Olivar Renovado', categoria: 'Parques', fecha: 'Mar 2024', zona: 'San Isidro' },
    { id: 3, titulo: 'Mejoramiento del Alumbrado Público', categoria: 'Alumbrado', fecha: 'Feb 2024', zona: 'San Isidro' },
    { id: 4, titulo: 'Puntos Limpios en el distrito', categoria: 'Limpieza Pública', fecha: 'Ene 2024', zona: 'San Isidro' },
  ];

  const novedades = [
    { id: 1, titulo: 'Nueva planta de valorización de residuos', tipo: 'Noticia', fecha: '13 May 2024' },
    { id: 2, titulo: '¡Juntos mantenemos San Isidro limpio!', tipo: 'Campaña', fecha: '10 May 2024' },
    { id: 3, titulo: 'Horarios de recolección en feriado', tipo: 'Aviso', fecha: '09 May 2024' },
  ];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Canal Comunitario LimpiApp</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'obras' && styles.tabActive]}
            onPress={() => setActiveTab('obras')}>
            <ThemedText style={[styles.tabText, activeTab === 'obras' && styles.tabTextActive]}>Obras</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'novedades' && styles.tabActive]}
            onPress={() => setActiveTab('novedades')}>
            <ThemedText style={[styles.tabText, activeTab === 'novedades' && styles.tabTextActive]}>Novedades</ThemedText>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {activeTab === 'obras' && (
            <View style={styles.listContainer}>
              <ThemedText type="title">Obras Realizadas</ThemedText>
              {obras.map((obra) => (
                <ThemedView key={obra.id} type="backgroundElement" style={styles.card}>
                  <ThemedText type="smallBold" style={styles.badge}>{obra.categoria}</ThemedText>
                  <ThemedText type="subtitle">{obra.titulo}</ThemedText>
                  <ThemedText type="small" style={styles.meta}>📍 {obra.zona} • 📅 {obra.fecha}</ThemedText>
                </ThemedView>
              ))}
            </View>
          )}

          {activeTab === 'novedades' && (
            <View style={styles.listContainer}>
              <ThemedText type="title">Novedades y Avisos</ThemedText>
              {novedades.map((nov) => (
                <ThemedView key={nov.id} type="backgroundElement" style={styles.card}>
                  <ThemedText type="smallBold" style={[styles.badge, { backgroundColor: '#1976d2' }]}>{nov.tipo}</ThemedText>
                  <ThemedText type="subtitle">{nov.titulo}</ThemedText>
                  <ThemedText type="small" style={styles.meta}>📅 {nov.fecha}</ThemedText>
                </ThemedView>
              ))}
            </View>
          )}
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
  tabRow: {
    flexDirection: 'row',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#eee',
  },
  tabActive: {
    backgroundColor: '#2e7d32',
  },
  tabText: {
    fontWeight: '600',
    color: '#333',
  },
  tabTextActive: {
    color: '#fff',
  },
  scrollContent: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  listContainer: {
    gap: Spacing.three,
  },
  card: {
    padding: Spacing.three,
    borderRadius: 12,
    gap: Spacing.one,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#2e7d32',
    color: '#fff',
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    fontSize: 12,
  },
  meta: {
    opacity: 0.7,
    marginTop: Spacing.one,
  },
});

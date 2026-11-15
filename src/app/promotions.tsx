import React from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function PromotionsScreen() {
  const promos = [
    { id: 1, comercio: 'EcoMarket', descuento: '15% de descuento', desc: 'En productos de limpieza ecológicos', exp: 'Válido hasta 31 de mayo' },
    { id: 2, comercio: 'LavaExpress', descuento: '20% de descuento', desc: 'En lavado ecológico de vehículos', exp: 'Válido hasta 25 de mayo' },
    { id: 3, comercio: 'Feria Verde', descuento: 'Entrada Libre', desc: 'Feria de reciclaje y medio ambiente', exp: 'Sábado 18 de mayo' },
  ];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Promociones y Comercios Locales</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ThemedText type="title">Beneficios por Reciclar</ThemedText>
          <ThemedText type="small" style={styles.subtitle}>
            Canjea tus cupones gracias a nuestros micropatrocinios locales.
          </ThemedText>

          {promos.map((promo) => (
            <ThemedView key={promo.id} type="backgroundElement" style={styles.card}>
              <ThemedText type="smallBold" style={styles.store}>{promo.comercio}</ThemedText>
              <ThemedText type="title" style={styles.discount}>{promo.descuento}</ThemedText>
              <ThemedText style={styles.desc}>{promo.desc}</ThemedText>
              <ThemedText type="small" style={styles.exp}>📅 {promo.exp}</ThemedText>

              <TouchableOpacity
                style={styles.button}
                onPress={() => Alert.alert('Cupón Canjeado', `Has obtenido el beneficio de ${promo.comercio}`)}>
                <ThemedText style={styles.buttonText}>Ver Cupón</ThemedText>
              </TouchableOpacity>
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
  subtitle: {
    opacity: 0.7,
  },
  card: {
    padding: Spacing.four,
    borderRadius: 12,
    gap: Spacing.two,
  },
  store: {
    color: '#2e7d32',
  },
  discount: {
    fontSize: 22,
  },
  desc: {
    opacity: 0.8,
  },
  exp: {
    opacity: 0.6,
  },
  button: {
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

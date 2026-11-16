import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function PromotionsScreen() {
  const [selectedDistrict, setSelectedDistrict] = useState('Pillcomarca');
  const [selectedFilter, setSelectedFilter] = useState('Todas');
  const [selectedPromo, setSelectedPromo] = useState<any | null>(null);
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const districts = ['Pillcomarca', 'Amarilis', 'Huánuco', 'Cayhuayna'];
  const filters = ['Todas', 'Comercios', 'Servicios', 'Eventos'];

  const promotionsList = [
    {
      id: 1,
      comercio: 'EcoMarket Los Pinos',
      distrito: 'Pillcomarca',
      categoria: 'Comercios',
      descuento: '15% OFF',
      descripcion: 'En toda la sección de productos ecológicos y biodegradables.',
      validez: 'Válido hasta 31 Mayo 2026',
      codigo: 'ECO-PINOS-15',
    },
    {
      id: 2,
      comercio: 'LavaCar El Trébol',
      distrito: 'Pillcomarca',
      categoria: 'Servicios',
      descuento: '20% OFF',
      descripcion: 'Lavado ecológico vehicular con ahorro de agua.',
      validez: 'Válido hasta 25 Mayo 2026',
      codigo: 'TREBOL-20OFF',
    },
    {
      id: 3,
      comercio: 'Feria Verde Municipal',
      distrito: 'Huánuco',
      categoria: 'Eventos',
      descuento: 'Ingreso Libre',
      descripcion: 'Trueque de botellas plásticas por plantas ornamentales y abono orgánico.',
      validez: 'Sábado 20 de Mayo',
      codigo: 'FERIA-VERDE-2026',
    },
    {
      id: 4,
      comercio: 'Café Orgánico Pillco',
      distrito: 'Pillcomarca',
      categoria: 'Comercios',
      descuento: '10% OFF',
      descripcion: 'En bebidas calientes presentando tu constancia de reciclaje.',
      validez: 'Válido hasta 30 Junio 2026',
      codigo: 'CAFE-VERDE-10',
    },
  ];

  const filteredPromos = promotionsList.filter((item) => {
    const matchesDistrict = item.distrito === selectedDistrict;
    const matchesFilter = selectedFilter === 'Todas' || item.categoria === selectedFilter;
    return matchesDistrict && matchesFilter;
  });

  const handleOpenCoupon = (promo: any) => {
    setSelectedPromo(promo);
    setQrModalVisible(true);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Cupones y Promociones Verdes</ThemedText>
        </View>

        <View style={styles.selectorRow}>
          <ThemedText type="smallBold">Distrito:</ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.districtScroll}>
            {districts.map((dist) => (
              <TouchableOpacity
                key={dist}
                style={[styles.districtChip, selectedDistrict === dist && styles.districtChipActive]}
                onPress={() => setSelectedDistrict(dist)}>
                <ThemedText style={[styles.districtText, selectedDistrict === dist && styles.districtTextActive]}>
                  {dist}
                </ThemedText>
              </TouchableOpacity>
            ))}
          </ScrollView>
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
          {filteredPromos.length === 0 ? (
            <ThemedText style={styles.emptyText}>No hay promociones disponibles para este distrito y categoría.</ThemedText>
          ) : (
            filteredPromos.map((promo) => (
              <ThemedView key={promo.id} type="backgroundElement" style={styles.card}>
                <View style={styles.cardHeader}>
                  <ThemedText type="smallBold" style={styles.storeName}>🏪 {promo.comercio}</ThemedText>
                  <View style={styles.discountBadge}>
                    <ThemedText style={styles.discountText}>{promo.descuento}</ThemedText>
                  </View>
                </View>
                <ThemedText type="subtitle" style={styles.title}>{promo.descripcion}</ThemedText>
                <ThemedText type="small" style={styles.validez}>📅 {promo.validez} • 📍 {promo.distrito}</ThemedText>

                <TouchableOpacity style={styles.couponBtn} onPress={() => handleOpenCoupon(promo)}>
                  <ThemedText style={styles.couponBtnText}>🎫 Ver Cupón / QR</ThemedText>
                </TouchableOpacity>
              </ThemedView>
            ))
          )}
        </ScrollView>

        {/* Modal de Cupón / QR */}
        <Modal visible={qrModalVisible} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <ThemedText type="subtitle" style={styles.modalTitle}>Cupón EcoPillco</ThemedText>
              {selectedPromo && (
                <>
                  <ThemedText type="smallBold" style={styles.modalStore}>{selectedPromo.comercio}</ThemedText>
                  <ThemedText type="title" style={styles.modalDiscount}>{selectedPromo.descuento}</ThemedText>
                  <ThemedText style={styles.modalDesc}>{selectedPromo.descripcion}</ThemedText>

                  <View style={styles.qrPlaceholder}>
                    <ThemedText style={styles.qrCodeText}>▓▒░ [ CÓDIGO QR ] ░▒▓</ThemedText>
                    <ThemedText type="code" style={styles.codeText}>{selectedPromo.codigo}</ThemedText>
                  </View>

                  <ThemedText type="small" style={styles.modalValid}>{selectedPromo.validez}</ThemedText>

                  <TouchableOpacity
                    style={styles.closeModalBtn}
                    onPress={() => setQrModalVisible(false)}>
                    <ThemedText style={styles.closeModalBtnText}>Cerrar</ThemedText>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </Modal>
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
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    backgroundColor: '#fff',
    gap: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  districtScroll: {
    gap: Spacing.two,
    alignItems: 'center',
  },
  districtChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e8f5e9',
  },
  districtChipActive: {
    backgroundColor: '#2e7d32',
  },
  districtText: {
    fontSize: 13,
    color: '#2e7d32',
    fontWeight: '600',
  },
  districtTextActive: {
    color: '#fff',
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
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
  },
  filterChipActive: {
    backgroundColor: '#2e7d32',
  },
  filterText: {
    fontSize: 13,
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
  storeName: {
    color: '#2e7d32',
  },
  discountBadge: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: 6,
  },
  discountText: {
    color: '#2e7d32',
    fontWeight: 'bold',
    fontSize: 14,
  },
  title: {
    color: '#333',
    fontSize: 16,
  },
  validez: {
    color: '#666',
  },
  couponBtn: {
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  couponBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: Spacing.five,
    color: '#666',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: Spacing.four,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: Spacing.four,
    alignItems: 'center',
    gap: Spacing.two,
  },
  modalTitle: {
    color: '#2e7d32',
  },
  modalStore: {
    color: '#666',
  },
  modalDiscount: {
    color: '#1b5e20',
    textAlign: 'center',
  },
  modalDesc: {
    textAlign: 'center',
    color: '#444',
  },
  qrPlaceholder: {
    width: '100%',
    padding: Spacing.four,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    marginVertical: Spacing.two,
    gap: Spacing.two,
  },
  qrCodeText: {
    fontSize: 22,
    letterSpacing: 2,
  },
  codeText: {
    fontSize: 18,
    backgroundColor: '#e8f5e9',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: 6,
    color: '#2e7d32',
  },
  modalValid: {
    color: '#666',
  },
  closeModalBtn: {
    width: '100%',
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  closeModalBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

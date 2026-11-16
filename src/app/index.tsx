import React, { useState, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, Modal, Platform, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WebBadge } from '@/components/web-badge';
import { Spacing } from '@/constants/theme';

export default function HomeScreen() {
  const [location, setLocation] = useState<Location.LocationObjectCoords | null>(null);
  const [proximityModalVisible, setProximityModalVisible] = useState(false);
  const [alertsModalVisible, setAlertsModalVisible] = useState(false);
  const [notificationsActive, setNotificationsActive] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          let curr = await Location.getCurrentPositionAsync({});
          setLocation(curr.coords);
        }
      } catch (e) {
        // Fallback location
      }
    })();

    // Simular pop-up de proximidad automático al cabo de 2 segundos para demostración
    const timer = setTimeout(() => {
      setProximityModalVisible(true);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  const handleActivateNotifications = () => {
    setNotificationsActive(true);
    Alert.alert('Notificaciones Activadas', 'Te avisaremos 5 minutos antes de que el camión de recolección pase por tu cuadra.');
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Encabezado */}
        <View style={styles.header}>
          <View style={styles.brandContainer}>
            <ThemedText type="title" style={styles.brandTitle}>EcoPillco</ThemedText>
            <TouchableOpacity style={styles.locationSelector} onPress={() => Alert.alert('Ubicación', 'Seleccionado: Pillcomarca - Sector 3 (Jr. Los Pinos)')}>
              <ThemedText type="small" style={styles.locationText}>📍 Pillcomarca - Sector 3 ▾</ThemedText>
            </TouchableOpacity>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setAlertsModalVisible(true)}>
              <ThemedText style={styles.iconText}>🔔</ThemedText>
              <View style={styles.badgeDot} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Mapa interactivo en vivo / Ruta del camión */}
        <View style={styles.mapContainer}>
          {Platform.OS === 'web' ? (
            <View style={styles.webMapFallback}>
              <ThemedText type="subtitle" style={styles.webMapTitle}>🚛 Mapa en Vivo - EcoPillco (Modo Web)</ThemedText>
              <ThemedText style={styles.webMapDesc}>
                El camión recolector se encuentra transitando por Jr. Los Pinos rumbo al Sector 3.
              </ThemedText>
              <View style={styles.webRouteBox}>
                <ThemedText type="smallBold" style={{ color: '#2e7d32' }}> Ruta Verde Activa: Sector 3 - Pillcomarca</ThemedText>
                <ThemedText type="small">Distancia estimada: 500 metros</ThemedText>
                <ThemedText type="small">Tiempo estimado de llegada: 4 minutos</ThemedText>
              </View>
              <TouchableOpacity
                style={styles.testPopupBtn}
                onPress={() => setProximityModalVisible(true)}>
                <ThemedText style={styles.testPopupBtnText}>🔔 Simular Pop-up de Proximidad</ThemedText>
              </TouchableOpacity>
            </View>
          ) : (
            <MapView
              style={styles.map}
              provider={PROVIDER_DEFAULT}
              showsUserLocation
              initialRegion={{
                latitude: location ? location.latitude : -9.9306,
                longitude: location ? location.longitude : -76.2422,
                latitudeDelta: 0.02,
                longitudeDelta: 0.02,
              }}>
              {/* Ruta verde simulada */}
              <Polyline
                coordinates={[
                  { latitude: -9.9306, longitude: -76.2422 },
                  { latitude: -9.9320, longitude: -76.2440 },
                  { latitude: -9.9340, longitude: -76.2460 },
                ]}
                strokeColor="#2e7d32"
                strokeWidth={5}
              />
              {/* Marcador camión en movimiento */}
              <Marker
                coordinate={{ latitude: -9.9320, longitude: -76.2440 }}
                title="Camión Recolector #4"
                description="A 500 metros (4 min aprox.)"
                pinColor="green"
              />
            </MapView>
          )}

          {/* Tarjeta inferior flotante */}
          <View style={styles.floatingCard}>
            <View style={styles.floatingInfo}>
              <ThemedText type="smallBold" style={styles.floatingTitle}>🚛 Camión de Recolección Cerca</ThemedText>
              <ThemedText type="small" style={styles.floatingDesc}>
                El camión más cercano está a <ThemedText type="smallBold">500 metros</ThemedText> - Llegará en aprox. <ThemedText type="smallBold">4 minutos</ThemedText>.
              </ThemedText>
            </View>

            <View style={styles.floatingActions}>
              <TouchableOpacity
                style={[styles.actionButton, notificationsActive && styles.actionButtonActive]}
                onPress={handleActivateNotifications}>
                <ThemedText style={styles.actionButtonText}>
                  {notificationsActive ? '🔔 Notificaciones Activas' : '🔔 Activar notificaciones'}
                </ThemedText>
              </TouchableOpacity>

              <View style={styles.quickRow}>
                <TouchableOpacity style={styles.quickSubBtn} onPress={() => router.push('/schedule')}>
                  <ThemedText style={styles.quickSubText}>📅 Horarios</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity style={styles.quickSubBtn} onPress={() => router.push('/citizen-map')}>
                  <ThemedText style={styles.quickSubText}>📍 Reportes</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity style={styles.quickSubBtn} onPress={() => router.push('/rating')}>
                  <ThemedText style={styles.quickSubText}>⭐ Calificar</ThemedText>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* Pop-up de Proximidad Automático */}
        <Modal visible={proximityModalVisible} animationType="fade" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <ThemedText type="title" style={styles.modalTitle}>¡El camión está cerca! 🚛</ThemedText>
              <ThemedText style={styles.modalText}>
                Tu camión de recolección está a <ThemedText type="smallBold">500 metros</ThemedText> de tu ubicación. Prepárate para sacar tus residuos segregados.
              </ThemedText>

              <TouchableOpacity
                style={styles.modalPrimaryBtn}
                onPress={() => setProximityModalVisible(false)}>
                <ThemedText style={styles.modalPrimaryBtnText}>¡Entendido, gracias!</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Modal de Alertas Institucionales */}
        <Modal visible={alertsModalVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <ThemedText type="title" style={styles.modalTitle}>Alertas Institucionales 🔔</ThemedText>
              <ScrollView contentContainerStyle={{ gap: Spacing.two, width: '100%' }}>
                <View style={styles.alertItem}>
                  <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>Campaña de Reciclaje Vecinal</ThemedText>
                  <ThemedText type="small">Hoy habrá puntos de acopio especiales en todos los parques de Pillcomarca desde las 08:00 AM.</ThemedText>
                </View>
                <View style={styles.alertItem}>
                  <ThemedText type="smallBold" style={{ color: '#e65100' }}>Aviso de Mantenimiento</ThemedText>
                  <ThemedText type="small">El camión de la ruta 3 pasará 10 minutos antes por labores de optimización vial.</ThemedText>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.modalPrimaryBtn}
                onPress={() => setAlertsModalVisible(false)}>
                <ThemedText style={styles.modalPrimaryBtnText}>Cerrar</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {Platform.OS === 'web' && <WebBadge />}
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
    paddingVertical: Spacing.two,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  brandContainer: {
    gap: 2,
  },
  brandTitle: {
    color: '#2e7d32',
    fontSize: 22,
  },
  locationSelector: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  locationText: {
    color: '#2e7d32',
    fontWeight: '600',
    fontSize: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  iconText: {
    fontSize: 18,
  },
  badgeDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#d32f2f',
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  webMapFallback: {
    flex: 1,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  webMapTitle: {
    color: '#1b5e20',
    textAlign: 'center',
  },
  webMapDesc: {
    textAlign: 'center',
    color: '#333',
  },
  webRouteBox: {
    backgroundColor: '#fff',
    padding: Spacing.three,
    borderRadius: 12,
    gap: Spacing.one,
    width: '100%',
    maxWidth: 360,
    borderLeftWidth: 4,
    borderLeftColor: '#2e7d32',
  },
  testPopupBtn: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: 8,
    marginTop: Spacing.two,
  },
  testPopupBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  floatingCard: {
    position: 'absolute',
    bottom: Spacing.three,
    left: Spacing.three,
    right: Spacing.three,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  floatingInfo: {
    gap: 2,
  },
  floatingTitle: {
    color: '#2e7d32',
  },
  floatingDesc: {
    color: '#444',
  },
  floatingActions: {
    gap: Spacing.two,
  },
  actionButton: {
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionButtonActive: {
    backgroundColor: '#1b5e20',
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  quickRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  quickSubBtn: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    paddingVertical: Spacing.one,
    borderRadius: 6,
    alignItems: 'center',
  },
  quickSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#333',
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
    gap: Spacing.three,
  },
  modalTitle: {
    color: '#2e7d32',
    textAlign: 'center',
  },
  modalText: {
    textAlign: 'center',
    color: '#444',
    lineHeight: 22,
  },
  modalPrimaryBtn: {
    width: '100%',
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.two,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalPrimaryBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  alertItem: {
    backgroundColor: '#f9f9f9',
    padding: Spacing.two,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#eee',
    gap: 2,
  },
});

import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Alert, TouchableOpacity, Modal, TextInput, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import SafeMap, { Marker, Polyline, PROVIDER_DEFAULT } from '@/components/safe-map';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabase';
import { Spacing } from '@/constants/theme';

export default function CitizenMapScreen() {
  const [location, setLocation] = useState<Location.LocationObjectCoords | null>(null);
  const [reportes, setReportes] = useState<any[]>([]);
  const [rutas, setRutas] = useState<any[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [selectedCoord, setSelectedCoord] = useState<{ latitude: number; longitude: number } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso denegado', 'Se necesita permiso de ubicación para mostrar el mapa.');
        return;
      }

      let currentLocation = await Location.getCurrentPositionAsync({});
      setLocation(currentLocation.coords);

      fetchData();
    })();
  }, []);

  const fetchData = async () => {
    try {
      // Cargar reportes
      const { data: reportesData, error: reportesError } = await supabase
        .from('reportes')
        .select('*');
      if (!reportesError && reportesData) {
        setReportes(reportesData);
      }

      // Cargar rutas
      const { data: rutasData, error: rutasError } = await supabase
        .from('rutas')
        .select('*');
      if (!rutasError && rutasData) {
        setRutas(rutasData);
      }
    } catch (error) {
      console.error('Error cargando datos de Supabase:', error);
    }
  };

  const handleMapPress = (e: any) => {
    const coord = e.nativeEvent.coordinate;
    setSelectedCoord(coord);
    setModalVisible(true);
  };

  const handleCreateReport = async () => {
    if (!selectedCoord || !descripcion.trim()) {
      Alert.alert('Error', 'Por favor ingresa una descripción para el reporte');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.from('reportes').insert([
        {
          descripcion: descripcion.trim(),
          lat: selectedCoord.latitude,
          lng: selectedCoord.longitude,
          estado: 'pendiente',
        },
      ]);

      if (error) throw error;

      Alert.alert('Éxito', 'Reporte creado correctamente');
      setModalVisible(false);
      setDescripcion('');
      setSelectedCoord(null);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo crear el reporte');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Mapa del Ciudadano - EcoPillco</ThemedText>
          <TouchableOpacity onPress={() => router.push('/login')} style={styles.loginBtn}>
            <ThemedText style={styles.loginBtnText}>Salir</ThemedText>
          </TouchableOpacity>
        </View>

        {Platform.OS === 'web' ? (
          <View style={styles.webFallback}>
            <ThemedText type="title">Mapa interactivo disponible en dispositivos móviles</ThemedText>
            <ThemedText style={styles.webText}>
              En la versión web, puedes registrar reportes simulados y consultar las rutas desde las tablas de Supabase.
            </ThemedText>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                setSelectedCoord({ latitude: -9.93, longitude: -76.24 });
                setModalVisible(true);
              }}>
              <ThemedText style={styles.actionBtnText}>Crear Reporte de Prueba</ThemedText>
            </TouchableOpacity>
          </View>
        ) : (
          <SafeMap
            style={styles.map}
            provider={PROVIDER_DEFAULT}
            showsUserLocation
            showsMyLocationButton
            initialRegion={{
              latitude: location ? location.latitude : -9.9306,
              longitude: location ? location.longitude : -76.2422,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
            onLongPress={handleMapPress}
            fallback={
              <View style={styles.webFallback}>
                <ThemedText type="title">Mapa interactivo disponible en dispositivos móviles</ThemedText>
                <ThemedText style={styles.webText}>
                  En la versión web, puedes registrar reportes simulados y consultar las rutas desde las tablas de Supabase.
                </ThemedText>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => {
                    setSelectedCoord({ latitude: -9.93, longitude: -76.24 });
                    setModalVisible(true);
                  }}>
                  <ThemedText style={styles.actionBtnText}>Crear Reporte de Prueba</ThemedText>
                </TouchableOpacity>
              </View>
            }>
            {/* Renderizar reportes */}
            {reportes.map((rep, index) => (
              <Marker
                key={rep.id || index}
                coordinate={{ latitude: rep.lat, longitude: rep.lng }}
                title={`Reporte: ${rep.estado}`}
                description={rep.descripcion}
                pinColor="red"
              />
            ))}

            {/* Renderizar rutas si tienen coordenadas */}
            {rutas.map((ruta, index) => {
              if (ruta.puntos && Array.isArray(ruta.puntos)) {
                return (
                  <Polyline
                    key={ruta.id || index}
                    coordinates={ruta.puntos}
                    strokeColor="#2e7d32"
                    strokeWidth={4}
                  />
                );
              }
              return null;
            })}
          </SafeMap>
        )}

        <View style={styles.footerInfo}>
          <ThemedText type="small">Mantén presionado el mapa para reportar acumulación de basura.</ThemedText>
        </View>

        {/* Modal para crear reporte */}
        <Modal visible={modalVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <ThemedText type="subtitle">Nuevo Reporte de Residuos</ThemedText>
              <ThemedText type="small" style={styles.coordsText}>
                {selectedCoord ? `${selectedCoord.latitude.toFixed(4)}, ${selectedCoord.longitude.toFixed(4)}` : ''}
              </ThemedText>

              <TextInput
                style={styles.input}
                placeholder="Descripción del problema (ej. Basura acumulada en esquina)"
                placeholderTextColor="#888"
                value={descripcion}
                onChangeText={setDescripcion}
                multiline
              />

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => setModalVisible(false)}>
                  <ThemedText style={styles.cancelBtnText}>Cancelar</ThemedText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.submitBtn]}
                  onPress={handleCreateReport}
                  disabled={loading}>
                  <ThemedText style={styles.submitBtnText}>{loading ? 'Enviando...' : 'Enviar Reporte'}</ThemedText>
                </TouchableOpacity>
              </View>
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
  loginBtn: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    backgroundColor: '#eee',
    borderRadius: 6,
  },
  loginBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  map: {
    flex: 1,
  },
  webFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  webText: {
    textAlign: 'center',
    opacity: 0.8,
  },
  actionBtn: {
    backgroundColor: '#2e7d32',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: 8,
  },
  actionBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  footerInfo: {
    padding: Spacing.three,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: Spacing.four,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  coordsText: {
    opacity: 0.6,
  },
  input: {
    height: 100,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: Spacing.two,
    textAlignVertical: 'top',
    fontSize: 16,
    color: '#000',
    backgroundColor: '#f9f9f9',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  modalBtn: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  cancelBtn: {
    backgroundColor: '#eee',
  },
  cancelBtnText: {
    color: '#333',
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: '#2e7d32',
  },
  submitBtnText: {
    color: '#fff',
    fontWeight: '600',
  },
});

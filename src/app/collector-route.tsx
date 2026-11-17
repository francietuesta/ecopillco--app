import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Alert, TouchableOpacity, FlatList, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import SafeMap, { Marker, Polyline, PROVIDER_DEFAULT } from '@/components/safe-map';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabase';
import { Spacing } from '@/constants/theme';

export default function CollectorRouteScreen() {
  const [location, setLocation] = useState<Location.LocationObjectCoords | null>(null);
  const [rutas, setRutas] = useState<any[]>([]);
  const [selectedRuta, setSelectedRuta] = useState<any>(null);
  const [reportes, setReportes] = useState<any[]>([]);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso denegado', 'Se requiere acceso a la ubicación para la ruta de recolección.');
        return;
      }

      let currentLocation = await Location.getCurrentPositionAsync({});
      setLocation(currentLocation.coords);

      // Iniciar seguimiento en tiempo real
      const subscriber = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000,
          distanceInterval: 10,
        },
        (newLoc) => {
          setLocation(newLoc.coords);
        }
      );

      fetchCollectorData();

      return () => {
        subscriber?.remove();
      };
    })();
  }, []);

  const fetchCollectorData = async () => {
    try {
      // Obtener rutas
      const { data: rutasData, error: rutasError } = await supabase
        .from('rutas')
        .select('*');

      if (!rutasError && rutasData) {
        setRutas(rutasData);
        if (rutasData.length > 0 && !selectedRuta) {
          setSelectedRuta(rutasData[0]);
        }
      }

      // Obtener reportes pendientes para recolector
      const { data: reportesData, error: reportesError } = await supabase
        .from('reportes')
        .select('*')
        .eq('estado', 'pendiente');

      if (!reportesError && reportesData) {
        setReportes(reportesData);
      }
    } catch (error) {
      console.error('Error cargando datos del recolector:', error);
    }
  };

  const handleUpdateRouteStatus = async (nuevoEstado: string) => {
    if (!selectedRuta) return;

    setUpdating(true);
    try {
      const { error } = await supabase
        .from('rutas')
        .update({ estado: nuevoEstado })
        .eq('id', selectedRuta.id);

      if (error) throw error;

      Alert.alert('Estado actualizado', `Ruta marcada como: ${nuevoEstado}`);
      setSelectedRuta({ ...selectedRuta, estado: nuevoEstado });
      fetchCollectorData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'No se pudo actualizar la ruta');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Ruta del Recolector - EcoPillco</ThemedText>
          <TouchableOpacity onPress={() => router.push('/login')} style={styles.loginBtn}>
            <ThemedText style={styles.loginBtnText}>Salir</ThemedText>
          </TouchableOpacity>
        </View>

        <View style={styles.content}>
          {/* Selector de Ruta */}
          <View style={styles.routeSelector}>
            <ThemedText type="small">Rutas Asignadas:</ThemedText>
            <FlatList
              horizontal
              data={rutas}
              keyExtractor={(item) => item.id?.toString() || Math.random().toString()}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.routeChip,
                    selectedRuta?.id === item.id && styles.routeChipSelected,
                  ]}
                  onPress={() => setSelectedRuta(item)}>
                  <ThemedText
                    style={[
                      styles.routeChipText,
                      selectedRuta?.id === item.id && styles.routeChipTextSelected,
                    ]}>
                    {item.nombre || 'Ruta sin nombre'} ({item.estado || 'pendiente'})
                  </ThemedText>
                </TouchableOpacity>
              )}
              contentContainerStyle={{ gap: Spacing.two }}
            />
          </View>

          {Platform.OS === 'web' ? (
            <View style={styles.webFallback}>
              <ThemedText type="title">Vista de Recolector (Web)</ThemedText>
              <ThemedText style={styles.webText}>
                Ruta seleccionada: {selectedRuta?.nombre || 'Ninguna'} - Estado: {selectedRuta?.estado || 'N/A'}
              </ThemedText>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.statusBtn, { backgroundColor: '#ff9800' }]}
                  onPress={() => handleUpdateRouteStatus('en_curso')}
                  disabled={updating}>
                  <ThemedText style={styles.statusBtnText}>Iniciar Ruta</ThemedText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.statusBtn, { backgroundColor: '#4caf50' }]}
                  onPress={() => handleUpdateRouteStatus('completada')}
                  disabled={updating}>
                  <ThemedText style={styles.statusBtnText}>Completar Ruta</ThemedText>
                </TouchableOpacity>
              </View>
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
            fallback={
              <View style={styles.webFallback}>
                <ThemedText type="title">Vista de Recolector (Web)</ThemedText>
                <ThemedText style={styles.webText}>
                  Ruta seleccionada: {selectedRuta?.nombre || 'Ninguna'} - Estado: {selectedRuta?.estado || 'N/A'}
                </ThemedText>
              </View>
            }>
              {/* Línea de la ruta seleccionada */}
              {selectedRuta?.puntos && Array.isArray(selectedRuta.puntos) && (
                <Polyline
                  coordinates={selectedRuta.puntos}
                  strokeColor="#1976d2"
                  strokeWidth={5}
                />
              )}

              {/* Reportes de acumulación como puntos de atención */}
              {reportes.map((rep, index) => (
                <Marker
                  key={rep.id || index}
                  coordinate={{ latitude: rep.lat, longitude: rep.lng }}
                  title="Punto de Residuos Reportado"
                  description={rep.descripcion}
                  pinColor="orange"
                />
              ))}
            </SafeMap>
          )}

          {/* Panel de Control de Ruta */}
          <View style={styles.controlPanel}>
            <ThemedText type="small">
              Estado actual: <ThemedText type="code">{selectedRuta?.estado || 'pendiente'}</ThemedText>
            </ThemedText>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.statusBtn, { backgroundColor: '#ff9800' }]}
                onPress={() => handleUpdateRouteStatus('en_curso')}
                disabled={updating}>
                <ThemedText style={styles.statusBtnText}>En Curso</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.statusBtn, { backgroundColor: '#4caf50' }]}
                onPress={() => handleUpdateRouteStatus('completada')}
                disabled={updating}>
                <ThemedText style={styles.statusBtnText}>Completada</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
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
  content: {
    flex: 1,
  },
  routeSelector: {
    padding: Spacing.three,
    backgroundColor: '#f5f5f5',
    gap: Spacing.one,
  },
  routeChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  routeChipSelected: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  routeChipText: {
    fontSize: 14,
    color: '#333',
  },
  routeChipTextSelected: {
    color: '#fff',
    fontWeight: 'bold',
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
  controlPanel: {
    padding: Spacing.three,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#eee',
    gap: Spacing.two,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statusBtn: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  statusBtnText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

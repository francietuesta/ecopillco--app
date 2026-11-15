import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function FieldRegistrationScreen() {
  const [tipoResiduo, setTipoResiduo] = useState('Plástico');
  const [peso, setPeso] = useState('');
  const [sector, setSector] = useState('Pillcomarca Centro');
  const [observacion, setObservacion] = useState('');
  const [loading, setLoading] = useState(false);

  const tipos = ['Plástico', 'Papel y Cartón', 'Vidrio', 'Metales', 'Orgánicos'];

  const handleSubmit = () => {
    if (!peso) {
      Alert.alert('Error', 'Por favor ingresa el peso en kilogramos');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      Alert.alert('Registro Exitoso', `Se registraron ${peso} kg de ${tipoResiduo} en ${sector}.`);
      setPeso('');
      setObservacion('');
    }, 1000);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Registro Operativo de Campo</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ThemedText type="title">Control de Pesaje y Tipificación</ThemedText>
          <ThemedText type="small" style={styles.opacity}>
            Módulo para recolectores y cuadrillas en el distrito de Pillcomarca.
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.formCard}>
            <ThemedText type="smallBold">Sector de Recolección:</ThemedText>
            <TextInput
              style={styles.input}
              value={sector}
              onChangeText={setSector}
              placeholder="Sector"
              placeholderTextColor="#888"
            />

            <ThemedText type="smallBold">Tipo de Residuo Aprovechable:</ThemedText>
            <View style={styles.chipRow}>
              {tipos.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, tipoResiduo === t && styles.chipActive]}
                  onPress={() => setTipoResiduo(t)}>
                  <ThemedText style={[styles.chipText, tipoResiduo === t && styles.chipTextActive]}>
                    {t}
                  </ThemedText>
                </TouchableOpacity>
              ))}
            </View>

            <ThemedText type="smallBold">Peso Registrado (Kilogramos):</ThemedText>
            <TextInput
              style={styles.input}
              placeholder="Ej. 125.5"
              placeholderTextColor="#888"
              keyboardType="numeric"
              value={peso}
              onChangeText={setPeso}
            />

            <ThemedText type="smallBold">Evidencia Fotográfica e Incidencias:</ThemedText>
            <TouchableOpacity
              style={styles.photoBtn}
              onPress={() => Alert.alert('Cámara', 'Captura fotográfica de evidencia activada con éxito.')}>
              <ThemedText style={styles.photoBtnText}>📸 Capturar Foto de Evidencia</ThemedText>
            </TouchableOpacity>

            <TextInput
              style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
              placeholder="Observaciones o incidencias (opcional)..."
              placeholderTextColor="#888"
              value={observacion}
              onChangeText={setObservacion}
              multiline
            />

            <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={loading}>
              <ThemedText style={styles.submitBtnText}>{loading ? 'Guardando...' : 'Registrar en Servidor'}</ThemedText>
            </TouchableOpacity>
          </ThemedView>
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
  formCard: {
    padding: Spacing.four,
    borderRadius: 12,
    gap: Spacing.three,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
    backgroundColor: '#fff',
    color: '#000',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#ccc',
    backgroundColor: '#fff',
  },
  chipActive: {
    backgroundColor: '#2e7d32',
    borderColor: '#2e7d32',
  },
  chipText: {
    fontSize: 14,
    color: '#333',
  },
  chipTextActive: {
    color: '#fff',
    fontWeight: 'bold',
  },
  photoBtn: {
    height: 44,
    backgroundColor: '#1976d2',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  photoBtnText: {
    color: '#fff',
    fontWeight: '600',
  },
  submitBtn: {
    height: 50,
    backgroundColor: '#2e7d32',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginTop: Spacing.one,
  },
  submitBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});

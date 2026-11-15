import React, { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

export default function AdminDashboardScreen() {
  const [activeTab, setActiveTab] = useState<'kpi' | 'usuarios' | 'reportes'>('kpi');

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <ThemedText type="link">← Volver</ThemedText>
          </TouchableOpacity>
          <ThemedText type="subtitle">Backoffice Municipal - Pillcomarca</ThemedText>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'kpi' && styles.tabActive]}
            onPress={() => setActiveTab('kpi')}>
            <ThemedText style={[styles.tabText, activeTab === 'kpi' && styles.tabTextActive]}>KPIs</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'usuarios' && styles.tabActive]}
            onPress={() => setActiveTab('usuarios')}>
            <ThemedText style={[styles.tabText, activeTab === 'usuarios' && styles.tabTextActive]}>Usuarios/Roles</ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'reportes' && styles.tabActive]}
            onPress={() => setActiveTab('reportes')}>
            <ThemedText style={[styles.tabText, activeTab === 'reportes' && styles.tabTextActive]}>Bandeja Incidencias</ThemedText>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {activeTab === 'kpi' && (
            <View style={styles.section}>
              <ThemedText type="title">Tablero de Control (KPIs)</ThemedText>
              
              <View style={styles.kpiGrid}>
                <ThemedView type="backgroundElement" style={styles.kpiCard}>
                  <ThemedText type="small" style={styles.kpiLabel}>Toneladas Valorizadas</ThemedText>
                  <ThemedText type="title" style={styles.kpiValue}>48.6 t</ThemedText>
                  <ThemedText type="small" style={styles.kpiSub}>+8% vs mes anterior</ThemedText>
                </ThemedView>

                <ThemedView type="backgroundElement" style={styles.kpiCard}>
                  <ThemedText type="small" style={styles.kpiLabel}>Cobertura Distrital</ThemedText>
                  <ThemedText type="title" style={styles.kpiValue}>96%</ThemedText>
                  <ThemedText type="small" style={styles.kpiSub}>Pillcomarca Centro & Periferia</ThemedText>
                </ThemedView>

                <ThemedView type="backgroundElement" style={styles.kpiCard}>
                  <ThemedText type="small" style={styles.kpiLabel}>Eficiencia de Unidades</ThemedText>
                  <ThemedText type="title" style={styles.kpiValue}>100%</ThemedText>
                  <ThemedText type="small" style={styles.kpiSub}>8 de 8 camiones operativos</ThemedText>
                </ThemedView>

                <ThemedView type="backgroundElement" style={styles.kpiCard}>
                  <ThemedText type="small" style={styles.kpiLabel}>Quejas Resueltas</ThemedText>
                  <ThemedText type="title" style={styles.kpiValue}>92%</ThemedText>
                  <ThemedText type="small" style={styles.kpiSub}>Tiempo prom: 45 min</ThemedText>
                </ThemedView>
              </View>

              <TouchableOpacity
                style={styles.exportBtn}
                onPress={() => Alert.alert('Exportado', 'Informe operativo exportado en formato PDF/Excel con éxito.')}>
                <ThemedText style={styles.exportBtnText}>📊 Exportar Informe Operativo</ThemedText>
              </TouchableOpacity>
            </View>
          )}

          {activeTab === 'usuarios' && (
            <View style={styles.section}>
              <ThemedText type="title">Gestión de Usuarios y Roles (2FA)</ThemedText>
              <ThemedText type="small" style={styles.opacity}>
                Administración de permisos para conductores, cuadrillas y supervisores.
              </ThemedText>

              {[
                { name: 'José Silva', rol: 'Conductor - Unidad 01', estado: 'Activo (2FA)' },
                { name: 'María Gonzales', rol: 'Supervisor de Campo', estado: 'Activo (2FA)' },
                { name: 'Carlos Aguilar', rol: 'Administrador Backoffice', estado: 'Activo (2FA)' },
              ].map((u, i) => (
                <ThemedView key={i} type="backgroundElement" style={styles.userCard}>
                  <ThemedText type="subtitle">{u.name}</ThemedText>
                  <ThemedText type="small">Rol: {u.rol}</ThemedText>
                  <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>{u.estado}</ThemedText>
                </ThemedView>
              ))}
            </View>
          )}

          {activeTab === 'reportes' && (
            <View style={styles.section}>
              <ThemedText type="title">Bandeja de Validación y Despacho</ThemedText>
              <ThemedText type="small" style={styles.opacity}>
                Incidencias y alertas de residuos reportadas por vecinos en Pillcomarca.
              </ThemedText>

              {[
                { id: 1, desc: 'Acumulación de desmonte en Av. Túpac Amaru', estado: 'Pendiente', hora: 'Hace 15 min' },
                { id: 2, desc: 'Contenedor lleno en Jr. Los Pinos', estado: 'Asignado a Cuadrilla 2', hora: 'Hace 45 min' },
              ].map((rep) => (
                <ThemedView key={rep.id} type="backgroundElement" style={styles.userCard}>
                  <ThemedText type="smallBold" style={{ color: '#d32f2f' }}>{rep.estado}</ThemedText>
                  <ThemedText type="subtitle">{rep.desc}</ThemedText>
                  <ThemedText type="small">⏱️ {rep.hora}</ThemedText>
                  <TouchableOpacity
                    style={styles.dispatchBtn}
                    onPress={() => Alert.alert('Despachado', `Incidencia #${rep.id} asignada a cuadrilla operativa.`)}>
                    <ThemedText style={styles.dispatchBtnText}>Despachar Cuadrilla</ThemedText>
                  </TouchableOpacity>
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
    gap: Spacing.one,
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
    fontSize: 13,
    color: '#333',
  },
  tabTextActive: {
    color: '#fff',
  },
  scrollContent: {
    padding: Spacing.four,
  },
  section: {
    gap: Spacing.three,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  kpiCard: {
    width: '47%',
    padding: Spacing.three,
    borderRadius: 12,
    gap: Spacing.one,
  },
  kpiLabel: {
    opacity: 0.7,
  },
  kpiValue: {
    fontSize: 24,
  },
  kpiSub: {
    fontSize: 11,
    color: '#2e7d32',
  },
  exportBtn: {
    backgroundColor: '#2e7d32',
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginTop: Spacing.two,
  },
  exportBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  opacity: {
    opacity: 0.7,
  },
  userCard: {
    padding: Spacing.three,
    borderRadius: 12,
    gap: Spacing.one,
  },
  dispatchBtn: {
    backgroundColor: '#1976d2',
    paddingVertical: Spacing.two,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  dispatchBtnText: {
    color: '#fff',
    fontWeight: '600',
  },
});

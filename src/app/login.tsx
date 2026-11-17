import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, View, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabase';
import { Spacing } from '@/constants/theme';
import { WebBadge } from '@/components/web-badge';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'roles' | 'credentials'>('roles');

  const handleRoleSelection = (role: 'ciudadano' | 'conductor' | 'administrativo') => {
    if (role === 'ciudadano') {
      router.replace('/');
    } else if (role === 'conductor') {
      router.replace('/collector-route');
    } else if (role === 'administrativo') {
      router.replace('/admin-dashboard');
    }
  };

  const handleCredentialLogin = async () => {
    if (!email || !password) {
      Alert.alert('Campos incompletos', 'Por favor ingresa tu correo y contraseña institucional.');
      return;
    }

    setLoading(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        const { data: userData, error: userError } = await supabase
          .from('usuarios')
          .select('*')
          .eq('email', email)
          .single();

        if (userError || !userData) {
          throw new Error(authError.message || 'Credenciales no encontradas en el sistema municipal.');
        }

        Alert.alert('Acceso Concedido', `Bienvenido, ${userData.nombre || email}`);
        const rol = userData.rol;
        if (rol === 'recolector' || rol === 'conductor') {
          router.replace('/collector-route');
        } else if (rol === 'admin' || rol === 'administrativo') {
          router.replace('/admin-dashboard');
        } else {
          router.replace('/');
        }
        return;
      }

      const user = authData.user;
      const { data: profile } = await supabase
        .from('usuarios')
        .select('*')
        .eq('id', user?.id)
        .single();

      Alert.alert('Acceso Concedido', 'Inicio de sesión exitoso.');
      const rol = profile?.rol;
      if (rol === 'recolector' || rol === 'conductor') {
        router.replace('/collector-route');
      } else if (rol === 'admin' || rol === 'administrativo') {
        router.replace('/admin-dashboard');
      } else {
        router.replace('/');
      }
    } catch (error: any) {
      Alert.alert('Error de Autenticación', error.message || 'Ocurrió un error al verificar tus credenciales.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Institucional */}
          <View style={styles.header}>
            <View style={styles.badgeContainer}>
              <ThemedText type="smallBold" style={styles.badgeText}>MUNICIPALIDAD DISTRITAL DE PILLCOMARCA</ThemedText>
            </View>
            <ThemedText type="title" style={styles.brandTitle}>EcoPillco</ThemedText>
            <ThemedText type="small" style={styles.subtitle}>
              Sistema Inteligente de Gestión de Residuos Sólidos y Servicios Municipales
            </ThemedText>
          </View>

          {/* Selector de Pestañas Principales (UX optimizada) */}
          <View style={styles.tabToggleRow}>
            <TouchableOpacity
              style={[styles.tabToggleBtn, activeTab === 'roles' && styles.tabToggleActive]}
              onPress={() => setActiveTab('roles')}>
              <ThemedText style={[styles.tabToggleText, activeTab === 'roles' && styles.tabToggleTextActive]}>
                🚀 Acceso por Roles
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabToggleBtn, activeTab === 'credentials' && styles.tabToggleActive]}
              onPress={() => setActiveTab('credentials')}>
              <ThemedText style={[styles.tabToggleText, activeTab === 'credentials' && styles.tabToggleTextActive]}>
                🔑 Credenciales
              </ThemedText>
            </TouchableOpacity>
          </View>

          {activeTab === 'roles' ? (
            <View style={styles.cardContainer}>
              <ThemedText type="subtitle" style={styles.cardHeading}>Seleccione su Perfil de Ingreso</ThemedText>
              <ThemedText type="small" style={styles.cardSubheading}>
                Elija su modalidad para acceder instantáneamente a las herramientas correspondientes:
              </ThemedText>

              <View style={styles.rolesList}>
                {/* Modo Ciudadano */}
                <TouchableOpacity
                  style={[styles.roleCard, styles.citizenCard]}
                  activeOpacity={0.85}
                  onPress={() => handleRoleSelection('ciudadano')}>
                  <View style={styles.roleIconBoxCitizen}>
                    <ThemedText style={styles.roleEmoji}>👤</ThemedText>
                  </View>
                  <View style={styles.roleInfo}>
                    <View style={styles.roleTitleRow}>
                      <ThemedText style={styles.roleTitle}>Modo Ciudadano</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>Ingreso libre →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleDesc}>
                      Monitorea el camión en tiempo real, horarios, alertas de proximidad, noticias, obras, promociones y reportes vecinales.
                    </ThemedText>
                  </View>
                </TouchableOpacity>

                {/* Modo Conductor */}
                <TouchableOpacity
                  style={[styles.roleCard, styles.driverCard]}
                  activeOpacity={0.85}
                  onPress={() => handleRoleSelection('conductor')}>
                  <View style={styles.roleIconBoxDriver}>
                    <ThemedText style={styles.roleEmoji}>🚛</ThemedText>
                  </View>
                  <View style={styles.roleInfo}>
                    <View style={styles.roleTitleRow}>
                      <ThemedText style={styles.roleTitle}>Modo Conductor</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#1976d2' }}>Operativo →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleDesc}>
                      Gestión de rutas de recolección GPS, seguimiento de puntos críticos y actualización de estados (En curso / Completada).
                    </ThemedText>
                  </View>
                </TouchableOpacity>

                {/* Modo Administrativo */}
                <TouchableOpacity
                  style={[styles.roleCard, styles.adminCard]}
                  activeOpacity={0.85}
                  onPress={() => handleRoleSelection('administrativo')}>
                  <View style={styles.roleIconBoxAdmin}>
                    <ThemedText style={styles.roleEmoji}>📊</ThemedText>
                  </View>
                  <View style={styles.roleInfo}>
                    <View style={styles.roleTitleRow}>
                      <ThemedText style={styles.roleTitle}>Modo Administrativo</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#e65100' }}>Backoffice →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleDesc}>
                      Tablero de control de KPIs municipales, gestión de usuarios, auditoría de campo y bandeja de despacho de incidencias.
                    </ThemedText>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.cardContainer}>
              <ThemedText type="subtitle" style={styles.cardHeading}>Acceso Institucional</ThemedText>
              <ThemedText type="small" style={styles.cardSubheading}>
                Ingrese sus credenciales de Supabase asignadas por la municipalidad:
              </ThemedText>

              <View style={styles.formGroup}>
                <View style={styles.inputWrapper}>
                  <ThemedText type="smallBold" style={styles.inputLabel}>Correo Electrónico</ThemedText>
                  <TextInput
                    style={styles.input}
                    placeholder="ej. supervisor@pillcomarca.gob.pe"
                    placeholderTextColor="#999"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <ThemedText type="smallBold" style={styles.inputLabel}>Contraseña</ThemedText>
                  <TextInput
                    style={styles.input}
                    placeholder="••••••••••••"
                    placeholderTextColor="#999"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                  />
                </View>

                <TouchableOpacity
                  style={styles.primaryButton}
                  activeOpacity={0.85}
                  onPress={handleCredentialLogin}
                  disabled={loading}>
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <ThemedText style={styles.primaryButtonText}>Iniciar Sesión en el Sistema</ThemedText>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.footerInfo}>
            <ThemedText type="small" style={styles.footerText}>
              Municipalidad Distrital de Pillcomarca • 2026
            </ThemedText>
          </View>
        </ScrollView>
      </SafeAreaView>
      {Platform.OS === 'web' && <WebBadge />}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f2f5f3',
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.four,
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.three,
    gap: 6,
    maxWidth: 440,
    width: '100%',
  },
  badgeContainer: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c8e6c9',
  },
  badgeText: {
    color: '#1b5e20',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  brandTitle: {
    color: '#1b5e20',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    opacity: 0.75,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: Spacing.two,
  },
  tabToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#e0e7e3',
    borderRadius: 12,
    padding: 4,
    width: '100%',
    maxWidth: 440,
    marginBottom: Spacing.three,
  },
  tabToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 9,
  },
  tabToggleActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabToggleText: {
    fontWeight: '600',
    fontSize: 13,
    color: '#555',
  },
  tabToggleTextActive: {
    color: '#1b5e20',
    fontWeight: 'bold',
  },
  cardContainer: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: Spacing.four,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: '#eaeaea',
    gap: Spacing.three,
  },
  cardHeading: {
    color: '#1b5e20',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  cardSubheading: {
    textAlign: 'center',
    opacity: 0.7,
    fontSize: 13,
    lineHeight: 18,
  },
  rolesList: {
    gap: Spacing.three,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: Spacing.three,
  },
  citizenCard: {
    backgroundColor: '#f4fbf7',
    borderColor: '#c8e6c9',
  },
  driverCard: {
    backgroundColor: '#f4f8fc',
    borderColor: '#bbdefb',
  },
  adminCard: {
    backgroundColor: '#fcf8f4',
    borderColor: '#ffe0b2',
  },
  roleIconBoxCitizen: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleIconBoxDriver: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#e3f2fd',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleIconBoxAdmin: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#fff3e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleEmoji: {
    fontSize: 22,
  },
  roleInfo: {
    flex: 1,
    gap: 2,
  },
  roleTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roleTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#222',
  },
  roleDesc: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  formGroup: {
    gap: Spacing.three,
    marginTop: Spacing.one,
  },
  inputWrapper: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    color: '#333',
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#dcdcdc',
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    fontSize: 15,
    backgroundColor: '#fafafa',
    color: '#000',
  },
  primaryButton: {
    height: 52,
    backgroundColor: '#2e7d32',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    marginTop: Spacing.two,
    shadowColor: '#2e7d32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footerInfo: {
    marginTop: Spacing.four,
    alignItems: 'center',
  },
  footerText: {
    opacity: 0.5,
    fontSize: 11,
  },
});

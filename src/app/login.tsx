import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, View, Platform, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabase';
import { Spacing } from '@/constants/theme';
import { WebBadge } from '@/components/web-badge';

const { width } = Dimensions.get('window');

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState<'roles' | 'credentials'>('roles');

  const handleSelectRole = (role: 'ciudadano' | 'conductor' | 'administrativo') => {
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
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Header Hero con Estética Municipal de Vanguardia */}
        <View style={styles.heroSection}>
          <View style={styles.heroBadge}>
            <ThemedText type="smallBold" style={styles.heroBadgeText}>🏛️ MUNICIPALIDAD DISTRITAL DE PILLCOMARCA</ThemedText>
          </View>
          <ThemedText type="title" style={styles.heroTitle}>EcoPillco</ThemedText>
          <ThemedText type="small" style={styles.heroSubtitle}>
            Plataforma Inteligente de Gestión Ambiental y Servicios Ciudadanos
          </ThemedText>
        </View>

        {/* Selector de Modo de Autenticación (Pestañas UX Modernas) */}
        <View style={styles.segmentedControl}>
          <TouchableOpacity
            style={[styles.segmentBtn, authMode === 'roles' && styles.segmentBtnActive]}
            activeOpacity={0.9}
            onPress={() => setAuthMode('roles')}>
            <ThemedText style={[styles.segmentText, authMode === 'roles' && styles.segmentTextActive]}>
              ✨ Ingreso por Roles
            </ThemedText>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segmentBtn, authMode === 'credentials' && styles.segmentBtnActive]}
            activeOpacity={0.9}
            onPress={() => setAuthMode('credentials')}>
            <ThemedText style={[styles.segmentText, authMode === 'credentials' && styles.segmentTextActive]}>
              🔐 Credenciales
            </ThemedText>
          </TouchableOpacity>
        </View>

        {authMode === 'roles' ? (
          <View style={styles.containerCard}>
            <View style={styles.cardHeader}>
              <ThemedText type="subtitle" style={styles.cardTitle}>Seleccione su Perfil</ThemedText>
              <ThemedText type="small" style={styles.cardDesc}>
                Elija su rol para acceder instantáneamente a las herramientas diseñadas para usted:
              </ThemedText>
            </View>

            <View style={styles.rolesGrid}>
              {/* Modo Ciudadano */}
              <TouchableOpacity
                style={[styles.roleBox, styles.roleBoxCitizen]}
                activeOpacity={0.8}
                onPress={() => handleSelectRole('ciudadano')}>
                <View style={styles.roleIconCircleCitizen}>
                  <ThemedText style={styles.roleEmoji}>👤</ThemedText>
                </View>
                <View style={styles.roleContent}>
                  <View style={styles.roleTitleRow}>
                    <ThemedText style={styles.roleName}>Modo Ciudadano</ThemedText>
                    <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>Entrar →</ThemedText>
                  </View>
                  <ThemedText type="small" style={styles.roleDetail}>
                    Mapa en vivo del camión, alertas de proximidad, horarios, noticias, obras y promociones locales.
                  </ThemedText>
                </View>
              </TouchableOpacity>

              {/* Modo Conductor */}
              <TouchableOpacity
                style={[styles.roleBox, styles.roleBoxDriver]}
                activeOpacity={0.8}
                onPress={() => handleSelectRole('conductor')}>
                <View style={styles.roleIconCircleDriver}>
                  <ThemedText style={styles.roleEmoji}>🚛</ThemedText>
                </View>
                <View style={styles.roleContent}>
                  <View style={styles.roleTitleRow}>
                    <ThemedText style={styles.roleName}>Modo Conductor</ThemedText>
                    <ThemedText type="smallBold" style={{ color: '#1976d2' }}>Entrar →</ThemedText>
                  </View>
                  <ThemedText type="small" style={styles.roleDetail}>
                    Rutas de recolección GPS, estado de unidades y atención de reportes de residuos en campo.
                  </ThemedText>
                </View>
              </TouchableOpacity>

              {/* Modo Administrativo */}
              <TouchableOpacity
                style={[styles.roleBox, styles.roleBoxAdmin]}
                activeOpacity={0.8}
                onPress={() => handleSelectRole('administrativo')}>
                <View style={styles.roleIconCircleAdmin}>
                  <ThemedText style={styles.roleEmoji}>📊</ThemedText>
                </View>
                <View style={styles.roleContent}>
                  <View style={styles.roleTitleRow}>
                    <ThemedText style={styles.roleName}>Modo Administrativo</ThemedText>
                    <ThemedText type="smallBold" style={{ color: '#e65100' }}>Entrar →</ThemedText>
                  </View>
                  <ThemedText type="small" style={styles.roleDetail}>
                    Tablero de control de KPIs, gestión de usuarios, auditoría y despacho municipal de incidencias.
                  </ThemedText>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.containerCard}>
            <View style={styles.cardHeader}>
              <ThemedText type="subtitle" style={styles.cardTitle}>Acceso Institucional</ThemedText>
              <ThemedText type="small" style={styles.cardDesc}>
                Ingrese con sus credenciales registradas en Supabase:
              </ThemedText>
            </View>

            <View style={styles.formContainer}>
              <View style={styles.inputGroup}>
                <ThemedText type="smallBold" style={styles.inputLabel}>Correo Institucional</ThemedText>
                <TextInput
                  style={styles.textInput}
                  placeholder="ej. admin@pillcomarca.gob.pe"
                  placeholderTextColor="#888"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View style={styles.inputGroup}>
                <ThemedText type="smallBold" style={styles.inputLabel}>Contraseña</ThemedText>
                <TextInput
                  style={styles.textInput}
                  placeholder="••••••••••••"
                  placeholderTextColor="#888"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </View>

              <TouchableOpacity
                style={styles.submitButton}
                activeOpacity={0.85}
                onPress={handleCredentialLogin}
                disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.submitButtonText}>Iniciar Sesión</ThemedText>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.footer}>
          <ThemedText type="small" style={styles.footerText}>
            © 2026 Municipalidad Distrital de Pillcomarca • Versión 1.0.0
          </ThemedText>
        </View>

      </ScrollView>
      {Platform.OS === 'web' && <WebBadge />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0f2417',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSection: {
    alignItems: 'center',
    marginBottom: Spacing.four,
    gap: 8,
    width: '100%',
    maxWidth: 460,
  },
  heroBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  heroBadgeText: {
    color: '#a3e4d7',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: '#d0d7d3',
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: Spacing.two,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    padding: 4,
    width: '100%',
    maxWidth: 460,
    marginBottom: Spacing.three,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  segmentBtnActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  segmentText: {
    fontWeight: '600',
    fontSize: 14,
    color: '#a3e4d7',
  },
  segmentTextActive: {
    color: '#1b5e20',
    fontWeight: 'bold',
  },
  containerCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: Spacing.four,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
    gap: Spacing.three,
  },
  cardHeader: {
    gap: 4,
  },
  cardTitle: {
    color: '#1b5e20',
    fontSize: 20,
    fontWeight: 'bold',
  },
  cardDesc: {
    color: '#555',
    fontSize: 13,
    lineHeight: 18,
  },
  rolesGrid: {
    gap: Spacing.three,
  },
  roleBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: 16,
    borderWidth: 1.5,
    gap: Spacing.three,
  },
  roleBoxCitizen: {
    backgroundColor: '#f4fbf7',
    borderColor: '#c8e6c9',
  },
  roleBoxDriver: {
    backgroundColor: '#f4f8fc',
    borderColor: '#bbdefb',
  },
  roleBoxAdmin: {
    backgroundColor: '#fcf8f4',
    borderColor: '#ffe0b2',
  },
  roleIconCircleCitizen: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleIconCircleDriver: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#e3f2fd',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleIconCircleAdmin: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#fff3e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleEmoji: {
    fontSize: 26,
  },
  roleContent: {
    flex: 1,
    gap: 3,
  },
  roleTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roleName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
  },
  roleDetail: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  formContainer: {
    gap: Spacing.three,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    color: '#333',
  },
  textInput: {
    height: 52,
    borderWidth: 1,
    borderColor: '#dcdcdc',
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    fontSize: 15,
    backgroundColor: '#fafafa',
    color: '#000',
  },
  submitButton: {
    height: 54,
    backgroundColor: '#2e7d32',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    marginTop: Spacing.one,
    shadowColor: '#2e7d32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    marginTop: Spacing.four,
    alignItems: 'center',
  },
  footerText: {
    color: '#a3e4d7',
    opacity: 0.7,
    fontSize: 11,
  },
});

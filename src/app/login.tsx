import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, View } from 'react-native';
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
  const [selectedRole, setSelectedRole] = useState<'ciudadano' | 'conductor' | 'administrativo'>('ciudadano');

  const handleSelectRole = (role: 'ciudadano' | 'conductor' | 'administrativo') => {
    setSelectedRole(role);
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
          throw new Error(authError.message || 'Credenciales no encontradas en el sistema.');
        }

        Alert.alert('¡Bienvenido!', `Acceso exitoso: ${userData.nombre || email}`);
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

      Alert.alert('¡Bienvenido!', 'Sesión iniciada con éxito.');
      const rol = profile?.rol;
      if (rol === 'recolector' || rol === 'conductor') {
        router.replace('/collector-route');
      } else if (rol === 'admin' || rol === 'administrativo') {
        router.replace('/admin-dashboard');
      } else {
        router.replace('/');
      }
    } catch (error: any) {
      Alert.alert('Error de Autenticación', error.message || 'Credenciales inválidas.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          {/* Header Branding */}
          <View style={styles.brandHeader}>
            <View style={styles.municipalBadge}>
              <ThemedText type="smallBold" style={styles.badgeText}>MUNICIPALIDAD DE PILLCOMARCA</ThemedText>
            </View>
            <ThemedText type="title" style={styles.brandTitle}>EcoPillco</ThemedText>
            <ThemedText type="small" style={styles.brandSubtitle}>
              Gestión ambiental inteligente y servicios municipales para la comunidad
            </ThemedText>
          </View>

          {/* Segmented Tab Bar */}
          <View style={styles.segmentedControl}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'roles' && styles.segmentBtnActive]}
              activeOpacity={0.8}
              onPress={() => setActiveTab('roles')}>
              <ThemedText style={[styles.segmentText, activeTab === 'roles' && styles.segmentTextActive]}>
                🚀 Modo de Ingreso
              </ThemedText>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'credentials' && styles.segmentBtnActive]}
              activeOpacity={0.8}
              onPress={() => setActiveTab('credentials')}>
              <ThemedText style={[styles.segmentText, activeTab === 'credentials' && styles.segmentTextActive]}>
                🔑 Credenciales
              </ThemedText>
            </TouchableOpacity>
          </View>

          {activeTab === 'roles' ? (
            <View style={styles.card}>
              <ThemedText type="subtitle" style={styles.cardTitle}>Seleccione su Rol</ThemedText>
              <ThemedText type="small" style={styles.cardDesc}>
                Elija cómo desea interactuar con la plataforma hoy:
              </ThemedText>

              <View style={styles.rolesList}>
                {/* Ciudadano */}
                <TouchableOpacity
                  style={[styles.roleCard, selectedRole === 'ciudadano' && styles.roleCardSelected]}
                  activeOpacity={0.85}
                  onPress={() => handleSelectRole('ciudadano')}>
                  <View style={styles.roleIconBox}>
                    <ThemedText style={styles.roleEmoji}>👤</ThemedText>
                  </View>
                  <View style={styles.roleDetails}>
                    <View style={styles.roleHeaderRow}>
                      <ThemedText style={styles.roleName}>Modo Ciudadano</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#10B981' }}>Entrar →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleSub}>
                      Mapa en vivo, alertas de camiones, horarios, noticias, obras y promociones.
                    </ThemedText>
                  </View>
                </TouchableOpacity>

                {/* Conductor */}
                <TouchableOpacity
                  style={[styles.roleCard, selectedRole === 'conductor' && styles.roleCardSelected]}
                  activeOpacity={0.85}
                  onPress={() => handleSelectRole('conductor')}>
                  <View style={[styles.roleIconBox, { backgroundColor: '#E0F2FE' }]}>
                    <ThemedText style={styles.roleEmoji}>🚛</ThemedText>
                  </View>
                  <View style={styles.roleDetails}>
                    <View style={styles.roleHeaderRow}>
                      <ThemedText style={styles.roleName}>Modo Conductor</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#0284C7' }}>Entrar →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleSub}>
                      Rutas GPS en tiempo real, actualización de estados y reportes de campo.
                    </ThemedText>
                  </View>
                </TouchableOpacity>

                {/* Administrativo */}
                <TouchableOpacity
                  style={[styles.roleCard, selectedRole === 'administrativo' && styles.roleCardSelected]}
                  activeOpacity={0.85}
                  onPress={() => handleSelectRole('administrativo')}>
                  <View style={[styles.roleIconBox, { backgroundColor: '#FEF3C7' }]}>
                    <ThemedText style={styles.roleEmoji}>📊</ThemedText>
                  </View>
                  <View style={styles.roleDetails}>
                    <View style={styles.roleHeaderRow}>
                      <ThemedText style={styles.roleName}>Modo Administrativo</ThemedText>
                      <ThemedText type="smallBold" style={{ color: '#D97706' }}>Entrar →</ThemedText>
                    </View>
                    <ThemedText type="small" style={styles.roleSub}>
                      Tablero de KPIs, gestión de personal, auditoría y bandeja de incidencias.
                    </ThemedText>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.card}>
              <ThemedText type="subtitle" style={styles.cardTitle}>Acceso Institucional</ThemedText>
              <ThemedText type="small" style={styles.cardDesc}>
                Inicie sesión con su cuenta registrada en Supabase:
              </ThemedText>

              <View style={styles.formContainer}>
                <View style={styles.inputGroup}>
                  <ThemedText type="smallBold" style={styles.inputLabel}>Correo electrónico</ThemedText>
                  <TextInput
                    style={styles.inputField}
                    placeholder="ej. usuario@pillcomarca.gob.pe"
                    placeholderTextColor="#9CA3AF"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>

                <View style={styles.inputGroup}>
                  <ThemedText type="smallBold" style={styles.inputLabel}>Contraseña</ThemedText>
                  <TextInput
                    style={styles.inputField}
                    placeholder="••••••••••••"
                    placeholderTextColor="#9CA3AF"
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
                    <ThemedText style={styles.primaryButtonText}>Iniciar Sesión</ThemedText>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.footerContainer}>
            <ThemedText type="small" style={styles.footerText}>
              Municipalidad Distrital de Pillcomarca • 2026
            </ThemedText>
          </View>

        </ScrollView>
      </SafeAreaView>
      <WebBadge />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F8',
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: Spacing.four,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: Spacing.four,
    gap: 8,
    width: '100%',
    maxWidth: 420,
  },
  municipalBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgeText: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  brandTitle: {
    color: '#111827',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    color: '#6B7280',
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 18,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 14,
    padding: 4,
    width: '100%',
    maxWidth: 420,
    marginBottom: Spacing.three,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentText: {
    fontWeight: '600',
    fontSize: 13,
    color: '#6B7280',
  },
  segmentTextActive: {
    color: '#111827',
    fontWeight: 'bold',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: Spacing.four,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
    gap: Spacing.three,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: 'bold',
  },
  cardDesc: {
    color: '#6B7280',
    fontSize: 13,
    lineHeight: 18,
  },
  rolesList: {
    gap: Spacing.three,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: Spacing.three,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    gap: Spacing.three,
  },
  roleCardSelected: {
    borderColor: '#10B981',
    backgroundColor: '#F0FDF4',
  },
  roleIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roleEmoji: {
    fontSize: 22,
  },
  roleDetails: {
    flex: 1,
    gap: 2,
  },
  roleHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roleName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#111827',
  },
  roleSub: {
    fontSize: 12,
    color: '#6B7280',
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
    color: '#374151',
  },
  inputField: {
    height: 52,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    fontSize: 15,
    backgroundColor: '#F9FAFB',
    color: '#111827',
  },
  primaryButton: {
    height: 52,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    marginTop: Spacing.one,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  footerContainer: {
    marginTop: Spacing.four,
    alignItems: 'center',
  },
  footerText: {
    color: '#9CA3AF',
    fontSize: 11,
  },
});

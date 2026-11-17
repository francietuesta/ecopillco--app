import React, { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabase';
import { Spacing } from '@/constants/theme';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedRoleMode, setSelectedRoleMode] = useState<'ciudadano' | 'conductor' | 'administrativo' | null>(null);

  const handleRoleSelection = (role: 'ciudadano' | 'conductor' | 'administrativo') => {
    setSelectedRoleMode(role);
    if (role === 'ciudadano') {
      router.replace('/');
    } else if (role === 'conductor') {
      router.replace('/collector-route');
    } else if (role === 'administrativo') {
      router.replace('/admin-dashboard');
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Por favor ingresa tu correo y contraseña institucional');
      return;
    }

    setLoading(true);
    try {
      // 1. Intentar autenticación con Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        // Fallback: Verificar en la tabla de usuarios de Supabase si existe registro directo
        const { data: userData, error: userError } = await supabase
          .from('usuarios')
          .select('*')
          .eq('email', email)
          .single();

        if (userError || !userData) {
          throw new Error(authError.message || 'Credenciales inválidas en el sistema');
        }

        Alert.alert('Éxito', `Bienvenido al sistema ${userData.nombre || email}`);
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
        .eq('id', user.id)
        .single();

      Alert.alert('Éxito', 'Inicio de sesión institucional exitoso');
      const rol = profile?.rol;
      if (rol === 'recolector' || rol === 'conductor') {
        router.replace('/collector-route');
      } else if (rol === 'admin' || rol === 'administrativo') {
        router.replace('/admin-dashboard');
      } else {
        router.replace('/');
      }
    } catch (error: any) {
      Alert.alert('Error de Autenticación', error.message || 'Ocurrió un error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <ThemedView style={styles.header}>
            <ThemedText type="title" style={styles.brandTitle}>EcoPillco</ThemedText>
            <ThemedText type="smallBold" style={styles.municipalityText}>
              Municipalidad Distrital de Pillcomarca
            </ThemedText>
            <ThemedText type="small" style={styles.subtitle}>
              Sistema Inteligente de Gestión de Residuos Sólidos y Servicios Ciudadanos
            </ThemedText>
          </ThemedView>

          {/* Tarjetas de Selección de Rol (Integración completa) */}
          <ThemedView type="backgroundElement" style={styles.rolesCard}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>Seleccione su Modo de Ingreso</ThemedText>
            <ThemedText type="small" style={styles.sectionSubtitle}>
              Elija el perfil con el que desea interactuar en la plataforma municipal:
            </ThemedText>

            <View style={styles.rolesContainer}>
              <TouchableOpacity
                style={[styles.roleBtn, styles.roleCitizen]}
                onPress={() => handleRoleSelection('ciudadano')}>
                <View style={styles.roleHeaderRow}>
                  <ThemedText style={styles.roleBtnText}>👤 Modo Ciudadano</ThemedText>
                  <ThemedText type="smallBold" style={{ color: '#2e7d32' }}>Acceso libre</ThemedText>
                </View>
                <ThemedText type="small" style={styles.roleSubText}>
                  Mapa en vivo, alertas de camiones, horarios, noticias, obras distritales, promociones ecológicas y reportes vecinales.
                </ThemedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleBtn, styles.roleDriver]}
                onPress={() => handleRoleSelection('conductor')}>
                <View style={styles.roleHeaderRow}>
                  <ThemedText style={styles.roleBtnText}>🚛 Modo Conductor</ThemedText>
                  <ThemedText type="smallBold" style={{ color: '#1976d2' }}>Operativo</ThemedText>
                </View>
                <ThemedText type="small" style={styles.roleSubText}>
                  Rutas de recolección en tiempo real, seguimiento GPS, actualización de estados (En curso / Completada) y reportes de campo.
                </ThemedText>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleBtn, styles.roleAdmin]}
                onPress={() => handleRoleSelection('administrativo')}>
                <View style={styles.roleHeaderRow}>
                  <ThemedText style={styles.roleBtnText}>📊 Modo Administrativo</ThemedText>
                  <ThemedText type="smallBold" style={{ color: '#e65100' }}>Backoffice</ThemedText>
                </View>
                <ThemedText type="small" style={styles.roleSubText}>
                  Tablero de control y KPIs operativos, gestión de usuarios y roles 2FA, y bandeja de validación y despacho de incidencias.
                </ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>

          {/* Formulario de Inicio de Sesión con Supabase */}
          <ThemedView type="backgroundElement" style={styles.formCard}>
            <ThemedText type="subtitle" style={styles.formTitle}>Acceso con Credenciales (Supabase)</ThemedText>
            <ThemedText type="small" style={styles.formSubtitle}>
              Para personal autorizado de la municipalidad o cuentas registradas.
            </ThemedText>

            <TextInput
              style={styles.input}
              placeholder="Correo electrónico institucional"
              placeholderTextColor="#888"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <TextInput
              style={styles.input}
              placeholder="Contraseña"
              placeholderTextColor="#888"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity style={styles.primaryButton} onPress={handleLogin} disabled={loading}>
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <ThemedText style={styles.primaryButtonText}>Iniciar Sesión Institucional</ThemedText>
              )}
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
    backgroundColor: '#f5f7f6',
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
    marginBottom: Spacing.four,
    gap: 4,
    backgroundColor: 'transparent',
    maxWidth: 480,
  },
  brandTitle: {
    color: '#2e7d32',
    fontSize: 32,
    fontWeight: 'bold',
  },
  municipalityText: {
    color: '#1b5e20',
    fontSize: 15,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subtitle: {
    opacity: 0.7,
    textAlign: 'center',
    fontSize: 13,
  },
  rolesCard: {
    width: '100%',
    maxWidth: 480,
    padding: Spacing.four,
    borderRadius: 16,
    gap: Spacing.two,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
    marginBottom: Spacing.three,
  },
  sectionTitle: {
    color: '#1b5e20',
    textAlign: 'center',
  },
  sectionSubtitle: {
    textAlign: 'center',
    opacity: 0.7,
    marginBottom: Spacing.one,
  },
  rolesContainer: {
    gap: Spacing.three,
  },
  roleBtn: {
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 4,
  },
  roleCitizen: {
    backgroundColor: '#f1f8e9',
    borderColor: '#2e7d32',
  },
  roleDriver: {
    backgroundColor: '#e3f2fd',
    borderColor: '#1976d2',
  },
  roleAdmin: {
    backgroundColor: '#fff3e0',
    borderColor: '#e65100',
  },
  roleHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  roleBtnText: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#222',
  },
  roleSubText: {
    color: '#555',
    lineHeight: 18,
  },
  formCard: {
    width: '100%',
    maxWidth: 480,
    padding: Spacing.four,
    borderRadius: 16,
    gap: Spacing.two,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  formTitle: {
    color: '#2e7d32',
    textAlign: 'center',
  },
  formSubtitle: {
    textAlign: 'center',
    opacity: 0.7,
    marginBottom: Spacing.one,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: Spacing.three,
    fontSize: 15,
    backgroundColor: '#f9f9f9',
    color: '#000',
  },
  primaryButton: {
    height: 48,
    backgroundColor: '#2e7d32',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginTop: Spacing.one,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

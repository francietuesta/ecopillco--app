import * as Device from 'expo-device';
import { Platform, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { AnimatedIcon } from '@/components/animated-icon';
import { HintRow } from '@/components/hint-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WebBadge } from '@/components/web-badge';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';

function getDevMenuHint() {
  if (Platform.OS === 'web') {
    return <ThemedText type="small">use browser devtools</ThemedText>;
  }
  if (Device.isDevice) {
    return (
      <ThemedText type="small">
        shake device or press <ThemedText type="code">m</ThemedText> in terminal
      </ThemedText>
    );
  }
  const shortcut = Platform.OS === 'android' ? 'cmd+m (or ctrl+m)' : 'cmd+d';
  return (
    <ThemedText type="small">
      press <ThemedText type="code">{shortcut}</ThemedText>
    </ThemedText>
  );
}

export default function HomeScreen() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.heroSection}>
          <AnimatedIcon />
          <ThemedText type="title" style={styles.title}>
            EcoPillco App
          </ThemedText>
          <ThemedText type="small" style={styles.subtitle}>
            Sistema Inteligente de Gestión de Residuos Sólidos
          </ThemedText>
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.stepContainer}>
          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/login')}>
            <ThemedText style={styles.navButtonText}>🔑 Iniciar Sesión (Login)</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/citizen-map')}>
            <ThemedText style={styles.navButtonText}>🗺️ Mapa del Ciudadano & Reportes</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/collector-route')}>
            <ThemedText style={styles.navButtonText}>🚛 Ruta del Recolector</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/admin-dashboard')}>
            <ThemedText style={styles.navButtonText}>📊 Backoffice Municipal (Admin Dashboard)</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/field-registro')}>
            <ThemedText style={styles.navButtonText}>📝 Registro Operativo de Campo</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/schedule')}>
            <ThemedText style={styles.navButtonText}>📅 Cronograma Distrital Pillcomarca</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/news')}>
            <ThemedText style={styles.navButtonText}>📢 Novedades y Obras</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/promotions')}>
            <ThemedText style={styles.navButtonText}>🏷️ Promociones & Comercios Locales</ThemedText>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navButton} onPress={() => router.push('/rating')}>
            <ThemedText style={styles.navButtonText}>⭐ Califica el Servicio</ThemedText>
          </TouchableOpacity>
        </ThemedView>

        <ThemedView type="backgroundElement" style={[styles.stepContainer, { marginTop: Spacing.two }]}>
          <HintRow title="Supabase" hint={<ThemedText type="code">Conectado (.env)</ThemedText>} />
          <HintRow title="Dev tools" hint={getDevMenuHint()} />
        </ThemedView>

        {Platform.OS === 'web' && <WebBadge />}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    gap: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.one,
    marginTop: Spacing.three,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    opacity: 0.7,
  },
  stepContainer: {
    gap: Spacing.two,
    alignSelf: 'stretch',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.four,
  },
  navButton: {
    backgroundColor: '#2e7d32',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 8,
    alignItems: 'center',
  },
  navButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});

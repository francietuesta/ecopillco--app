import React, { useState } from 'react';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  useWindowDimensions,
} from 'react-native';
import { MobileWrapper } from '@/components/mobile-wrapper';
import { SessionProvider, useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import { SimulationProvider } from '@/lib/simulation';
import { DropdownMenu } from '@/components/DropdownMenu';

const menuItems = [
  { label: 'inicio', to: '/' },
  { label: 'novedades', to: '/news' },
  { label: 'avisos', to: '/promotions' },
  { label: 'beneficios', to: '/rating' },
  { label: 'centro de ayuda', to: '/help-tutorials' },
  { label: 'reportar un problema', to: '/explore' },
  { label: 'cronograma distrital', to: '/schedule' },
];

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const { profile } = useSession();
  const [showMenu, setShowMenu] = useState(false);

  return (
    <SessionProvider>
      <ThemeProvider
        value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: UI.background, primary: UI.primary, text: UI.ink, card: UI.surface } }}
      >
        <StatusBar style="light" />
        <MobileWrapper>
          <SessionContent
            isDesktop={isDesktop}
            profile={profile}
            showMenu={showMenu}
            setShowMenu={setShowMenu}
          />
        </MobileWrapper>
      </ThemeProvider>
    </SessionProvider>
  );
}

function SessionContent({ isDesktop, profile, showMenu, setShowMenu }: {
  isDesktop: boolean;
  profile: any;
  showMenu: boolean;
  setShowMenu: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { width } = useWindowDimensions();
  const menuWidth = width * 0.8;

  return (
    <View style={styles.container}>
      <SimulationProvider
        key={`${profile?.id || 'guest'}:${profile?.role || ''}`}
      >
        <Navigator
          isDesktop={isDesktop}
          showMenu={showMenu}
          setShowMenu={setShowMenu}
          profile={profile}
        />
        {showMenu && profile?.role === 'ciudadano' && <DropdownMenu items={menuItems} visible={showMenu} onClose={() => setShowMenu(false)} />}
      </SimulationProvider>

      {/* Botón de menú para ciudadanos */}
      {profile?.role === 'ciudadano' && (
        <TouchableOpacity
          style={[
            styles.menuButton,
            showMenu && styles.menuButtonOpen,
          ]}
          onPress={() => setShowMenu(!showMenu)}
        >
          <Text style={styles.menuButtonText}>Menú</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: UI.background,
  },
  menuButton: {
    position: 'absolute',
    left: 10,
    top: 20,
    zIndex: 10,
    backgroundColor: UI.primary,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  menuButtonOpen: {
    // no extra styles needed, just toggle
  },
  menuButtonText: {
    color: UI.background,
    fontWeight: 'bold',
    fontSize: 14,
  },
});

function Navigator({ isDesktop, showMenu, setShowMenu, profile }: { isDesktop: boolean; showMenu: boolean; setShowMenu: React.Dispatch<React.SetStateAction<boolean>>; profile: any }) {
  const { ready } = useSession();
  // Usar el profile pasado por props si está disponible, sino de useSession
  const effectiveProfile = profile || useSession().profile;
  if (!ready) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={UI.primary} accessibilityLabel="Cargando tu sesión" /></View>;

  // Si es escritorio (>= 1024px), el único acceso posible es el panel administrativo
  if (isDesktop) {
    return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={profile?.role !== 'administrativo'}><Stack.Screen name="login" /></Stack.Protected>
      <Stack.Protected guard={profile?.role === 'administrativo'}>
        <Stack.Screen name="admin-dashboard" />
        <Stack.Screen name="field-registro" />
        <Stack.Screen name="waste-typing" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="help-tutorials" />
      </Stack.Protected>
    </Stack>;
  }
  // Vista móvil: routing normal con todas las rutas (incluye Módulo 7).
  // Cada pantalla se declara una sola vez, aunque la compartan varios roles.
  return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
    <Stack.Screen name="index" />
    <Stack.Protected guard={!profile}><Stack.Screen name="login" /></Stack.Protected>
    <Stack.Protected guard={profile?.role === 'ciudadano'}>
      <Stack.Screen name="news" /><Stack.Screen name="works" />
      <Stack.Screen name="schedule" /><Stack.Screen name="rating" /><Stack.Screen name="promotions" />
      <Stack.Screen name="citizen-map" /><Stack.Screen name="explore" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'ciudadano' || profile?.role === 'conductor' || profile?.role === 'administrativo'}>
      <Stack.Screen name="help-tutorials" />
      <Stack.Screen name="notifications" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor'}>
      <Stack.Screen name="collector-route" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor' || profile?.role === 'administrativo'}>
      <Stack.Screen name="field-registro" /><Stack.Screen name="waste-typing" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'administrativo'}>
      <Stack.Screen name="admin-dashboard" />
    </Stack.Protected>
  </Stack>;
}
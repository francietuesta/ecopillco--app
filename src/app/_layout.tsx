import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import { MobileWrapper } from '@/components/mobile-wrapper';
import { SessionProvider, useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import { SimulationProvider } from '@/lib/simulation';

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  return <SessionProvider><ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: UI.background, primary: UI.primary, text: UI.ink, card: UI.surface } }}>
    <StatusBar style="light" />
    <MobileWrapper><SessionContent isDesktop={isDesktop} /></MobileWrapper>
  </ThemeProvider></SessionProvider>;
}

function SessionContent({ isDesktop }: { isDesktop: boolean }) {
  const { profile } = useSession();
  return <SimulationProvider key={`${profile?.id || 'guest'}:${profile?.role || ''}`}><Navigator isDesktop={isDesktop} /></SimulationProvider>;
}

function Navigator({ isDesktop }: { isDesktop: boolean }) {
  const { profile, ready } = useSession();
  if (!ready) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={UI.primary} accessibilityLabel="Cargando tu sesión" /></View>;

  // Si es escritorio (>= 1024px), el único acceso posible es el panel administrativo
  if (isDesktop) {
    return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="privacy" />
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
    <Stack.Screen name="privacy" />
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
      <Stack.Screen name="collector-map" />
      <Stack.Screen name="conductor-profile" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor' || profile?.role === 'administrativo'}>
      <Stack.Screen name="field-registro" /><Stack.Screen name="waste-typing" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'administrativo'}>
      <Stack.Screen name="admin-dashboard" />
    </Stack.Protected>
  </Stack>;
}
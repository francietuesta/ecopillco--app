import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { MobileWrapper } from '@/components/mobile-wrapper';
import { SessionProvider, useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import { SimulationProvider } from '@/lib/simulation';

export default function RootLayout() {
  return <SessionProvider><ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: UI.background, primary: UI.primary, text: UI.ink, card: UI.surface } }}>
    <StatusBar style="light" />
    <MobileWrapper><SessionContent /></MobileWrapper>
  </ThemeProvider></SessionProvider>;
}

function SessionContent() {
  const { profile } = useSession();
  return <SimulationProvider key={`${profile?.id || 'guest'}:${profile?.role || ''}`}><Navigator /></SimulationProvider>;
}

function Navigator() {
  const { profile, ready } = useSession();
  if (!ready) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={UI.primary} accessibilityLabel="Cargando tu sesión" /></View>;
  return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
    <Stack.Screen name="index" />
    <Stack.Protected guard={!profile}><Stack.Screen name="login" /></Stack.Protected>
    <Stack.Protected guard={profile?.role === 'ciudadano'}>
      <Stack.Screen name="news" /><Stack.Screen name="works" />
      <Stack.Screen name="schedule" /><Stack.Screen name="rating" /><Stack.Screen name="promotions" />
      <Stack.Screen name="citizen-map" /><Stack.Screen name="explore" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor'}><Stack.Screen name="collector-route" /></Stack.Protected>
    <Stack.Protected guard={profile?.role === 'administrativo'}><Stack.Screen name="admin-dashboard" /></Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor' || profile?.role === 'administrativo'}><Stack.Screen name="field-registro" /><Stack.Screen name="waste-typing" /></Stack.Protected>
  </Stack>;
}

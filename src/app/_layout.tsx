import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import { MobileWrapper } from '@/components/mobile-wrapper';
import { AppErrorBoundary } from '@/components/app-error-boundary';
import { SessionProvider, useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import { SimulationProvider } from '@/lib/simulation';
import { DriverGpsProvider } from '@/lib/driver-gps';
import { LiveFleetProvider } from '@/lib/fleet-live';
import { usePushNotifications } from '@/lib/push-notifications';
import { useLocalTruckAlert } from '@/lib/local-truck-alerts';
import { ArrivalRatingPrompt } from '@/components/ui/arrival-rating-prompt';

export default function RootLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  // Oculta el splash en cuanto el layout raíz monta. Si la restauración de la
  // sesión se demora, la app muestra el inicio de sesión en vez de quedarse
  // congelada en el logo.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return <AppErrorBoundary><SessionProvider><ThemeProvider value={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: UI.background, primary: UI.primary, text: UI.ink, card: UI.surface } }}>
    <StatusBar style="light" />
    <MobileWrapper><SessionContent isDesktop={isDesktop} /></MobileWrapper>
  </ThemeProvider></SessionProvider></AppErrorBoundary>;
}

function SessionContent({ isDesktop }: { isDesktop: boolean }) {
  const { profile } = useSession();
  return <DriverGpsProvider key={`${profile?.id || 'guest'}:${profile?.role || ''}`}>
    <SimulationProvider>
      <LiveFleetProvider>
        <Navigator isDesktop={isDesktop} />
      </LiveFleetProvider>
    </SimulationProvider>
  </DriverGpsProvider>;
}

function Navigator({ isDesktop }: { isDesktop: boolean }) {
  const { profile, ready } = useSession();
  const stack = isDesktop ? <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="eliminar-cuenta" />
      <Stack.Screen name="reset-password" />
      <Stack.Protected guard={profile?.role !== 'administrativo' && profile?.role !== 'supervisor'}><Stack.Screen name="login" /></Stack.Protected>
      <Stack.Protected guard={!!profile}>
        <Stack.Screen name="notifications" />
        <Stack.Screen name="help-tutorials" />
        <Stack.Screen name="account" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'administrativo' || profile?.role === 'supervisor'}>
        <Stack.Screen name="admin-dashboard" />
        <Stack.Screen name="admin-live-map" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'conductor' || profile?.role === 'administrativo' || profile?.role === 'supervisor'}>
        <Stack.Screen name="field-registro" />
        <Stack.Screen name="waste-typing" />
      </Stack.Protected>
      <Stack.Protected guard={profile?.role === 'conductor'}>
        <Stack.Screen name="collector-route" />
        <Stack.Screen name="collector-map" />
        <Stack.Screen name="collector-live-map" />
        <Stack.Screen name="conductor-profile" />
      </Stack.Protected>
    </Stack> : <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: UI.background } }}>
    <Stack.Screen name="index" />
    <Stack.Screen name="privacy" />
    <Stack.Screen name="eliminar-cuenta" />
    <Stack.Screen name="reset-password" />
    <Stack.Protected guard={!profile}><Stack.Screen name="login" /></Stack.Protected>
    <Stack.Protected guard={!profile || profile?.role === 'ciudadano'}>
      <Stack.Screen name="news" /><Stack.Screen name="works" />
      <Stack.Screen name="schedule" /><Stack.Screen name="rating" /><Stack.Screen name="promotions" />
      <Stack.Screen name="citizen-map" /><Stack.Screen name="citizen-live-map" /><Stack.Screen name="explore" />
      <Stack.Screen name="data-policy" />
      <Stack.Screen name="citizen-tour" />
      <Stack.Screen name="tutorials" />
      <Stack.Screen name="alert-residuos" />
      <Stack.Screen name="balance" />
    </Stack.Protected>
    <Stack.Protected guard={!profile || profile?.role === 'ciudadano' || profile?.role === 'conductor' || profile?.role === 'administrativo' || profile?.role === 'supervisor'}>
      <Stack.Screen name="help-tutorials" />
      <Stack.Screen name="notifications" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'ciudadano' || profile?.role === 'conductor' || profile?.role === 'administrativo' || profile?.role === 'supervisor'}>
      <Stack.Screen name="account" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor'}>
      <Stack.Screen name="collector-route" />
      <Stack.Screen name="collector-map" />
      <Stack.Screen name="collector-live-map" />
      <Stack.Screen name="conductor-profile" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'conductor' || profile?.role === 'administrativo'}>
      <Stack.Screen name="field-registro" /><Stack.Screen name="waste-typing" />
    </Stack.Protected>
    <Stack.Protected guard={profile?.role === 'administrativo' || profile?.role === 'supervisor'}>
      <Stack.Screen name="admin-dashboard" />
      <Stack.Screen name="admin-live-map" />
    </Stack.Protected>
  </Stack>;

  // El Stack se monta siempre: Expo Router oculta el splash nativo cuando el
  // navegador está listo. Sin esto, si la sesión tarda en restaurarse el splash
  // podía quedarse visible indefinidamente.
  return <>
    {stack}
    <BackgroundServices />
    {ready ? null : <View style={styles.loadingOverlay}>
      <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando tu sesión" />
    </View>}
  </>;
}

/**
 * Hooks globales que no pintan interfaz. Se separan del Navigator porque
 * `useLocalTruckAlert` lee la simulación de la flota (que cambia cada segundo)
 * y, si viviera en el Navigator, re-renderizaría toda la navegación y haría
 * que los botones se sientan lentos o no respondan.
 */
function BackgroundServices() {
  return <>
    <PushNotificationsBridge />
    <LocalTruckAlertBridge />
    <ArrivalRatingPrompt />
  </>;
}

function PushNotificationsBridge() {
  usePushNotifications();
  return null;
}

/** Este puente sí se actualiza con la simulación, pero aislado del resto. */
function LocalTruckAlertBridge() {
  useLocalTruckAlert();
  return null;
}

const styles = StyleSheet.create({
  loadingOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: UI.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});
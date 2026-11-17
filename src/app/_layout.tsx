import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
        }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="index" />
        <Stack.Screen name="collector-route" />
        <Stack.Screen name="admin-dashboard" />
        <Stack.Screen name="news" />
        <Stack.Screen name="works" />
        <Stack.Screen name="schedule" />
        <Stack.Screen name="rating" />
        <Stack.Screen name="promotions" />
        <Stack.Screen name="citizen-map" />
        <Stack.Screen name="field-registro" />
        <Stack.Screen name="explore" />
      </Stack>
    </ThemeProvider>
  );
}

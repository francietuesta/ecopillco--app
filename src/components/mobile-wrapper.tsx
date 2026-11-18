import { type PropsWithChildren } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { usePathname } from 'expo-router';
import { cardShadow, UI } from '@/constants/theme';

export function MobileWrapper({ children }: PropsWithChildren) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  // El panel administrativo usa todo el ancho de la pantalla en computadora.
  const adminRoute = pathname === '/admin-dashboard';
  const desktop = Platform.OS === 'web' && width > 520 && !adminRoute;
  return (
    <View style={[styles.outer, adminRoute && styles.fullOuter, desktop && styles.desktop]}>
      <View style={[styles.frame, desktop && styles.desktopFrame, adminRoute && styles.fullFrame]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: UI.background, alignItems: 'center' },
  fullOuter: { alignItems: 'stretch' },
  desktop: { backgroundColor: '#E9EEF0', paddingVertical: 24 },
  frame: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: UI.background, overflow: 'hidden' },
  fullFrame: { maxWidth: '100%' },
  desktopFrame: { borderRadius: 24, borderWidth: 1, borderColor: '#DEE5E8', ...cardShadow },
});

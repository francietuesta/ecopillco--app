import { type PropsWithChildren, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { usePathname } from 'expo-router';
import { cardShadow, UI } from '@/constants/theme';
import { useSession } from '@/lib/session';

// El panel administrativo usa todo el ancho de la pantalla en computadora.
// Se usa includes porque la ruta puede llegar con barra final, subruta o prefijo.
function isAdminPath(value: string | null | undefined) {
  return (value ?? '').split(/[?#]/)[0].replace(/\/+$/, '').includes('/admin-dashboard');
}

const subscribeToLocation = () => () => {};
// En React Native `window` existe, pero `window.location` no. Hay que validar
// ambos: si no, el primer render lanza "Cannot read property 'pathname'".
const getClientPath = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return '';
  return window.location?.pathname ?? '';
};
const getServerPath = () => '';

export function MobileWrapper({ children }: PropsWithChildren) {
  const { width } = useWindowDimensions();
  const { profile } = useSession();
  const pathname = usePathname();
  // Respaldo: en web se lee la URL real, por si el router aún no reporta la ruta.
  const locationPath = useSyncExternalStore(subscribeToLocation, getClientPath, getServerPath);
  // Una sesión administrativa siempre usa el ancho completo. Así el panel no
  // depende de que el router ya haya reportado /admin-dashboard al hidratar.
  const adminRoute = profile?.role === 'administrativo' || isAdminPath(pathname) || isAdminPath(locationPath);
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
  desktop: { backgroundColor: '#E4EBF5', paddingVertical: 24 },
  frame: { flex: 1, width: '100%', maxWidth: 480, backgroundColor: UI.background, overflow: 'hidden' },
  fullFrame: { maxWidth: '100%', width: '100%', alignSelf: 'stretch' },
  desktopFrame: { borderRadius: 26, borderWidth: 1, borderColor: '#DCE6F2', ...cardShadow },
});

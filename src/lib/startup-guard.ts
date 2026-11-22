import { Alert } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

/**
 * Guardia de arranque: se ejecuta antes que expo-router y antes de montar
 * cualquier pantalla. Su objetivo es que un error silencioso nunca deje la app
 * atrapada en el splash nativo.
 *
 * 1. Oculta el splash en cuanto el runtime de JavaScript está disponible.
 * 2. Captura errores globales (incluidos los de carga de módulos) y los muestra
 *    en un Alert, para poder diagnosticar el APK en un teléfono real.
 */

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = {
  setGlobalHandler?: (handler: GlobalErrorHandler) => void;
  getGlobalHandler?: () => GlobalErrorHandler | undefined;
};

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const stack = (error.stack || '').split('\n').slice(0, 5).join('\n');
    return `${error.name}: ${error.message}${stack ? `\n\n${stack}` : ''}`;
  }
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function reportStartupError(error: unknown): void {
  const detail = describeError(error);
  // Queda en el log nativo (adb logcat) además del aviso en pantalla.
  console.error('[EcoPillco · arranque]', detail);
  try {
    Alert.alert(
      'No pudimos abrir EcoPillco',
      `${detail}\n\nEnvía este mensaje al equipo para corregirlo.`,
      [{ text: 'Entendido' }],
      { cancelable: true },
    );
  } catch {
    // Si el runtime aún no puede mostrar Alert, el error queda en el log.
  }
}

// Ocultar el splash de inmediato: si React falla, se verá el error en vez del logo.
SplashScreen.hideAsync().catch(() => undefined);

const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
if (errorUtils?.setGlobalHandler) {
  const previous = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    reportStartupError(error);
    // Los errores no fatales siguen su curso normal (p. ej. promesas rechazadas).
    if (!isFatal && previous) previous(error, isFatal);
  });
}

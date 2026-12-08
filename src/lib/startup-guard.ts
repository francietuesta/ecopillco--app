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

/**
 * Expo Router divide las pantallas en trozos (chunks) durante el desarrollo web.
 * Antes de descargar un trozo intenta requerirlo de forma síncrona, y Metro
 * informa ese tanteo como error fatal "Requiring unknown module <id>" aunque el
 * trozo se cargue enseguida. No es un fallo de la app: es ruido esperado.
 */
function isMetroChunkProbe(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /^Requiring unknown module "\d+"\./.test(message);
}

function reportStartupError(error: unknown): void {
  const detail = describeError(error);
  // El detalle completo queda en el log nativo (adb logcat), nunca en la UI de
  // una compilación de producción: las trazas revelan rutas y versiones internas.
  console.error('[EcoPillco · arranque]', detail);
  try {
    Alert.alert(
      'No pudimos abrir EcoPillco',
      __DEV__
        ? `${detail}\n\nEnvía este mensaje al equipo para corregirlo.`
        : 'Ocurrió un problema al iniciar la app. Cierra y vuelve a abrirla; si continúa, contacta a la administración.',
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
    // El tanteo de chunks de Expo Router se registra como error fatal y luego se
    // recupera solo; avisar aquí llenaría la pantalla de avisos que no son fallos.
    if (isMetroChunkProbe(error)) {
      console.debug('[EcoPillco · arranque] Metro cargó una pantalla en diferido.');
    } else if (isFatal) {
      reportStartupError(error);
    } else {
      // Fallos no fatales (promesas rechazadas, avisos de librerías): sólo log.
      console.warn('[EcoPillco · arranque]', describeError(error));
    }
    // En desarrollo devolvemos el control a LogBox para no ocultar fallos reales.
    // En un APK de release se mantiene el aviso en pantalla en lugar de cerrar.
    if (__DEV__) {
      try {
        previous?.(error, isFatal);
      } catch {
        // Si el manejador anterior vuelve a lanzar, el aviso ya quedó registrado.
      }
    }
  });
}

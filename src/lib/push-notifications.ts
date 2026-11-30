import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { router, type Href } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';

/**
 * Notificaciones push · camión a 5 minutos del domicilio.
 *
 * La app registra el token de Expo Push del dispositivo en Supabase
 * (`push_tokens`). El servidor (Edge Function `notificar-camion-cerca`) compara
 * la última posición publicada por cada camión con la casa del vecino y envía
 * la push cuando la ETA es de 5 minutos o menos. Esa push la entrega el sistema
 * operativo, por lo que llega aunque la app esté cerrada.
 */

export const TRUCK_CHANNEL_ID = 'camion-cerca';
export const NOTIFICATION_SOUND = 'notification.wav';

type NotificationsModule = typeof import('expo-notifications');

let moduleCache: NotificationsModule | null = null;
let handlerReady = false;

/** Carga expo-notifications solo en Android/iOS; en web no existe push remoto. */
export function notificationsModule(): NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  if (!moduleCache) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      moduleCache = require('expo-notifications') as NotificationsModule;
    } catch {
      moduleCache = null;
    }
  }
  return moduleCache;
}

function ensureForegroundHandler(N: NotificationsModule): void {
  if (handlerReady) return;
  handlerReady = true;
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Pide permiso de notificaciones. Devuelve true si la app puede mostrar avisos. */
export async function ensureNotificationPermission(ask = true): Promise<boolean> {
  const N = notificationsModule();
  if (!N) return false;
  ensureForegroundHandler(N);
  try {
    let permission = await N.getPermissionsAsync();
    if (permission.status !== 'granted' && ask) {
      permission = await N.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      });
    }
    return permission.granted
      || permission.ios?.status === N.IosAuthorizationStatus.PROVISIONAL
      || permission.ios?.status === N.IosAuthorizationStatus.EPHEMERAL;
  } catch {
    return false;
  }
}

/** Crea/actualiza el canal de Android. Sin `sound` usa el sonido del sistema. */
export async function ensureTruckChannel(sound?: string): Promise<void> {
  const N = notificationsModule();
  if (!N || Platform.OS !== 'android') return;
  try {
    await N.setNotificationChannelAsync(TRUCK_CHANNEL_ID, {
      name: 'Camión cerca de casa',
      description: 'Aviso cuando el camión de recolección está a 5 minutos de tu domicilio.',
      importance: N.AndroidImportance.HIGH,
      ...(sound ? { sound } : {}),
      vibrationPattern: [0, 250, 200, 250],
      lightColor: '#0F62D6',
      enableVibrate: true,
      showBadge: false,
    });
  } catch {
    // Sin canal el aviso no se muestra; no debe romper la app.
  }
}

/**
 * Crea el canal de Android (obligatorio desde Android 8) y registra el token
 * Expo Push en Supabase. No lanza errores: si faltan permisos o la migración,
 * la app sigue funcionando y se reintenta en el próximo inicio de sesión.
 */
export async function registerPushNotifications(usuarioId: string): Promise<boolean> {
  const N = notificationsModule();
  if (!N || !usuarioId || usuarioId.startsWith('admin-local')) return false;
  if (!Device.isDevice) return false;

  try {
    await ensureTruckChannel(NOTIFICATION_SOUND);
    if (!(await ensureNotificationPermission())) return false;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId
      ?? (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;
    if (!projectId) return false;

    const { data: token } = await N.getExpoPushTokenAsync({ projectId });
    if (!token) return false;

    // El RPC reasigna el token al usuario actual si el mismo celular cambió de
    // cuenta. Si la migración aún no está aplicada, el error se ignora.
    const { error } = await supabase.rpc('ecopillco_register_push_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
    return !error;
  } catch {
    return false;
  }
}

function openNotificationTarget(response: import('expo-notifications').NotificationResponse): void {
  const data = response.notification.request.content.data;
  const url = typeof data?.url === 'string' ? data.url : '';
  if (!url) return;
  try {
    router.push(url as Href);
  } catch {
    // Una ruta inválida nunca debe romper la navegación.
  }
}

/**
 * Hook de sesión: registra el token al iniciar sesión y abre la pantalla del
 * mapa cuando el vecino toca la notificación del camión.
 */
export function usePushNotifications(): void {
  const { profile } = useSession();

  useEffect(() => {
    if (!profile || Platform.OS === 'web') return;
    const N = notificationsModule();
    if (!N) return;
    ensureForegroundHandler(N);
    // El token se registra para todos los roles: los avisos masivos y las
    // alertas de geocerca también usan Expo Push. El modo `TRUCK_ALERT_MODE`
    // solo controla el aviso de "camión a 5 minutos".
    void registerPushNotifications(profile.id);

    const responseListener = N.addNotificationResponseReceivedListener((response) => {
      if (profile.role === 'ciudadano') openNotificationTarget(response);
      N.clearLastNotificationResponse();
    });

    // App abierta desde una push con la app cerrada.
    if (profile.role === 'ciudadano') {
      const last = N.getLastNotificationResponse();
      if (last) {
        openNotificationTarget(last);
        N.clearLastNotificationResponse();
      }
    }

    return () => { responseListener.remove(); };
  }, [profile]);
}

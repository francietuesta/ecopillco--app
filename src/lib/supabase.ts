import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
export const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();

// Sin estas variables el build no puede hablar con Supabase. createClient lanza
// un error en tiempo de carga del módulo, y ese error deja la app congelada en el
// splash. Con estos valores de relleno la app arranca y muestra un error de red
// visible en el inicio de sesión en lugar de quedarse en el logo.
const clientUrl = supabaseUrl || 'https://missing-config.supabase.co';
const clientKey = supabaseAnonKey || 'missing-anon-key';

/** Check the public Auth endpoint before creating an account; never writes data. */
export async function assertRegistrationAvailable() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let response: Response;
    try {
      response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
        headers: { apikey: supabaseAnonKey }, signal: controller.signal,
      });
    } catch {
      throw new Error(controller.signal.aborted
        ? 'El servidor tardó demasiado en responder. Inténtalo en unos minutos. (AUTH_TIMEOUT)'
        : 'No pudimos conectar con el servidor de cuentas. Revisa tu conexión; si el problema continúa, el servidor puede estar fuera de servicio. (AUTH_NETWORK)');
    }
    if (response.status === 404) {
      throw new Error('El servidor de cuentas no está disponible en la dirección configurada (HTTP 404). La administración debe corregir la URL de Supabase o la configuración del servidor. No es un error de tu correo ni de tu contraseña.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('El servidor rechazó la configuración de acceso de la app. La administración debe revisar la clave pública de Supabase y los permisos del servidor. (AUTH_CONFIG)');
    }
    if (response.status === 429) {
      throw new Error('Se alcanzó el límite de solicitudes. Espera unos minutos antes de volver a intentarlo. (AUTH_RATE_LIMIT)');
    }
    if (!response.ok) {
      throw new Error(`El servicio de cuentas está fallando (HTTP ${response.status}). Inténtalo más tarde; si continúa, contacta a la administración.`);
    }
    const settings: unknown = await response.json().catch(() => null);
    if (!settings || typeof settings !== 'object' || !('disable_signup' in settings) || typeof settings.disable_signup !== 'boolean') {
      throw new Error('La dirección configurada no devolvió una respuesta válida de Supabase. La administración debe revisar la URL de la API. (AUTH_INVALID_RESPONSE)');
    }
    if (settings.disable_signup) {
      throw new Error('El registro de nuevas cuentas está deshabilitado en Supabase. La administración debe habilitarlo para permitir crear cuentas.');
    }
    if ('external' in settings && settings.external && typeof settings.external === 'object' && 'email' in settings.external && settings.external.email === false) {
      throw new Error('El registro por correo está deshabilitado en Supabase. La administración debe habilitar el proveedor de correo electrónico.');
    }
  } finally {
    clearTimeout(timeout);
  }
}

const getStorage = () => {
  if (Platform.OS === 'web') {
    return {
      getItem: (key: string) => Promise.resolve(typeof window !== 'undefined' ? localStorage.getItem(key) : null),
      setItem: (key: string, value: string) => {
        if (typeof window !== 'undefined') localStorage.setItem(key, value);
        return Promise.resolve();
      },
      removeItem: (key: string) => {
        if (typeof window !== 'undefined') localStorage.removeItem(key);
        return Promise.resolve();
      },
    };
  }
  return AsyncStorage;
};

export const supabase = createClient(clientUrl, clientKey, {
  auth: {
    storage: getStorage(),
    storageKey: 'ecopillco.auth.session',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    // PKCE evita que el token quede expuesto en la URL: el intercambio del
    // código se hace en el cliente con el verificador guardado localmente.
    flowType: 'pkce',
  },
  global: {
    headers: { 'X-Client-Info': 'ecopillco-app' },
  },
});

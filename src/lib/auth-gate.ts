import { router, type Href } from 'expo-router';

export type AuthGateMode = 'login' | 'register';

/**
 * Ruta de la pantalla de acceso. En móvil permite abrir directamente la
 * pestaña "Crear Cuenta" cuando el invitado intenta usar una función.
 */
export function loginHref(mode: AuthGateMode = 'register'): Href {
  return {
    pathname: '/login',
    params: { modo: mode === 'register' ? 'registro' : 'login' },
  } as Href;
}

/** Envía al invitado a crear cuenta o iniciar sesión. */
export function goToLogin(mode: AuthGateMode = 'register') {
  router.push(loginHref(mode));
}

import { resetCampaignSession } from '@/lib/campaigns';
import { normalizePermissions, permissionsForRole, type PanelRole } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';

export type Role = PanelRole;
export type Profile = {
  id: string;
  role: Role;
  name: string;
  email?: string;
  permissions: string[];
  /** Etiqueta visible cuando la cuenta es de cuadrilla pero usa la UI del conductor. */
  displayRole?: string;
};

// Cuenta administrativa de demostración para el panel de escritorio.
// Primero se intenta autenticar en Supabase (para que el Módulo 3 escriba con
// un JWT real y RLS lo permita). Si la cuenta aún no existe, se usa este acceso
// local de respaldo, que guarda los cambios solo en el dispositivo.
export const ADMIN_EMAIL = 'francietuesta1@gmail.com';
export const ADMIN_PASSWORD = 'francie123#';
const ADMIN_STORAGE_KEY = 'ecopillco.admin-session';
/** Identificador de la sesión administrativa local (sin JWT de Supabase). */
export const LOCAL_ADMIN_ID = 'admin-local';
const ADMIN_PROFILE: Profile = {
  id: LOCAL_ADMIN_ID,
  role: 'administrativo',
  name: 'Administrador',
  permissions: permissionsForRole('administrativo'),
};

/** Roles que abren el panel de escritorio. */
function isPanelRole(role: Role | string | null | undefined): boolean {
  return role === 'administrativo' || role === 'supervisor';
}

/** Roles de la app móvil que una cuenta del panel también puede usar. */
function isMobileRole(role: Role | string | null | undefined): role is 'ciudadano' | 'conductor' {
  return role === 'ciudadano' || role === 'conductor';
}

/**
 * Recuerda con qué interfaz entró una cuenta del panel. Sin esto, al reabrir
 * la app se perdería la elección y volvería al panel administrativo.
 */
const VIEW_ROLE_KEY = (id: string) => `ecopillco.view-role.${id}`;

async function readViewRole(id: string): Promise<'ciudadano' | 'conductor' | null> {
  if (!id) return null;
  const value = await AsyncStorage.getItem(VIEW_ROLE_KEY(id)).catch(() => null);
  return value === 'ciudadano' || value === 'conductor' ? value : null;
}

async function writeViewRole(id: string, role: 'ciudadano' | 'conductor' | null): Promise<void> {
  if (!id) return;
  if (role) await AsyncStorage.setItem(VIEW_ROLE_KEY(id), role).catch(() => undefined);
  else await AsyncStorage.removeItem(VIEW_ROLE_KEY(id)).catch(() => undefined);
}

const SessionContext = createContext<{
  profile: Profile | null; ready: boolean; pendingEmail: string | null;
  signIn: (email: string, password: string, selectedRole?: Role) => Promise<SignInResult>;
  signInAsAdmin: (email: string, password: string) => Promise<SignInResult>;
  verifyCode: (code: string) => Promise<void>;
  cancelCode: () => Promise<void>;
  signOut: () => Promise<void>;
  /**
   * Limpia la sesión local sin consultar al servidor. Se usa después de
   * eliminar la cuenta: el usuario ya no existe en Supabase y `signOut`
   * fallaría al intentar cerrar un token que el servidor ya invalidó.
   */
  resetSession: () => Promise<void>;
} | null>(null);

/** Resultado del primer paso del acceso: sesión lista o código enviado al correo. */
export type SignInResult = { status: 'ok' } | { status: 'code_sent'; email: string };

function signInError(error: { code?: string; status?: number; message?: string; name?: string }): string {
  // Some self-hosted gateways do not expose the API-version header, so Auth
  // may omit `code`. Recognize known messages without displaying raw errors.
  const message = error.message || '';
  if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Tu correo todavía no está confirmado. Abre el mensaje de EcoPillco en tu correo y pulsa el enlace de confirmación. Revisa también la carpeta de spam; después vuelve a iniciar sesión.';
  }
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'El correo o la contraseña no son correctos. Usa los datos con los que creaste tu cuenta de EcoPillco.';
  }
  if (error.code === 'user_banned' || /user is banned|banned/i.test(message)) {
    return 'Tu cuenta está suspendida. Comunícate con la administración para recuperar el acceso.';
  }
  if (error.code === 'email_provider_disabled') {
    return 'El acceso por correo está deshabilitado en Supabase. Contacta a la administración.';
  }
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return 'Se alcanzó el límite de intentos. Espera unos minutos antes de volver a iniciar sesión.';
  }
  if (/invalid api key|invalid authentication credentials/i.test(message) || error.code === 'bad_jwt') {
    return 'El servidor rechazó la configuración de acceso de la app. La administración debe revisar la clave pública de Supabase. (AUTH_CONFIG)';
  }
  if (error.status && error.status >= 500) {
    return `El servidor no pudo iniciar la sesión (HTTP ${error.status}). Contacta a la administración para revisar los registros de Auth.`;
  }
  if (error.name === 'AuthRetryableFetchError' || /failed to fetch|network request failed|fetch failed/i.test(message)) {
    return 'No pudimos comunicarnos con el servidor de cuentas. Revisa tu conexión y vuelve a intentarlo. (AUTH_NETWORK)';
  }
  const reference = error.code && /^[a-z0-9_]+$/i.test(error.code) ? error.code : error.status ? `HTTP ${error.status}` : 'AUTH_UNKNOWN';
  return `No pudimos iniciar sesión. Contacta a la administración indicando esta referencia: ${reference}.`;
}

function codeSendError(error: { code?: string; status?: number; message?: string }): string {
  const message = error.message || '';
  if (error.status === 429 || error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit' || /rate limit/i.test(message)) {
    return 'Se enviaron demasiados códigos en poco tiempo. Espera unos minutos y vuelve a intentarlo.';
  }
  if (error.code === 'email_provider_disabled') {
    return 'El envío de correos está deshabilitado en Supabase. Contacta a la administración.';
  }
  if (error.code === 'email_address_not_authorized') {
    return 'El servidor de correo no tiene autorizada esta dirección. La administración debe revisar el SMTP de Supabase.';
  }
  if (/failed to fetch|network request failed|fetch failed/i.test(message)) {
    return 'No pudimos comunicarnos con el servidor de cuentas. Revisa tu conexión. (AUTH_NETWORK)';
  }
  return 'No pudimos enviar el código de verificación a tu correo. Inténtalo de nuevo en unos minutos.';
}

/**
 * Envía un código de 6 dígitos al correo para el segundo paso del acceso.
 * `allowCreate` se usa solo con la cuenta de demostración cuando todavía no
 * existe en Supabase Auth: el código confirma el correo al verificarlo.
 */
async function sendEmailCode(email: string, allowCreate = false) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: allowCreate } });
  if (error) throw new Error(codeSendError(error));
}

function normalizeRole(value: string): Role | null {
  const role = value.trim().toLowerCase();
  if (role === 'ciudadano') return 'ciudadano';
  if (role === 'conductor' || role === 'recolector') return 'conductor';
  if (role === 'cuadrilla' || role === 'cuadrillero' || role === 'cuadrilleros') return 'conductor';
  if (role === 'supervisor' || role === 'supervisora') return 'supervisor';
  if (['admin', 'administrador', 'administrativo'].includes(role)) return 'administrativo';
  return null;
}

const PROFILE_ERROR = 'No pudimos consultar ni crear tu perfil. Verifica que tu cuenta tenga un registro en usuarios vinculado a tu ID de autenticación.';
const SUSPENDED_PROFILE_ERROR = 'Tu cuenta está suspendida. Comunícate con la administración para recuperar el acceso.';

function metadataText(user: User, keys: string[]): string {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function defaultRole(): Role {
  // Public signups and missing-profile repairs can only create citizens.
  // Driver and administrative roles are assigned from the admin dashboard or
  // by a trusted database operator, never from client input or metadata.
  return 'ciudadano';
}

async function readProfile(id: string) {
  // `activo` y `permisos` llegan con migraciones posteriores; si aún no existen
  // se consulta el contrato anterior para no romper el inicio de sesión.
  const full = await supabase
    .from('usuarios')
    .select('rol, nombre, activo, permisos')
    .eq('id', id)
    .maybeSingle();
  if (!full.error) return full;

  const missingPermissions = full.error.code === '42703'
    || full.error.code === 'PGRST204'
    || /permisos/i.test(full.error.message);
  if (missingPermissions) {
    const withActive = await supabase
      .from('usuarios')
      .select('rol, nombre, activo')
      .eq('id', id)
      .maybeSingle();
    if (!withActive.error) return withActive;
  }

  return supabase.from('usuarios').select('rol, nombre').eq('id', id).maybeSingle();
}

async function createProfile(user: User): Promise<void> {
  const profile: Record<string, unknown> = {
    id: user.id,
    nombre: metadataText(user, ['nombre', 'full_name', 'name']) || 'Vecino',
    rol: defaultRole(),
    email: user.email?.trim() || null,
  };
  // El formulario de alta envía los datos personales del ciudadano en los
  // metadatos. Si el esquema todavía no tiene esas columnas, el insert vuelve
  // al contrato base sin romper el inicio de sesión.
  const citizenData: Record<string, unknown> = {
    dni: metadataText(user, ['dni']) || null,
    fecha_nacimiento: metadataText(user, ['fecha_nacimiento']) || null,
    telefono: metadataText(user, ['telefono']) || null,
    departamento: metadataText(user, ['departamento']) || null,
    provincia: metadataText(user, ['provincia']) || null,
    distrito: metadataText(user, ['distrito']) || null,
  };
  let { error } = await supabase.from('usuarios').insert({ ...profile, ...citizenData });
  // Antes de aplicar la migración de datos del ciudadano, reintenta sin ellos.
  if (error && (error.code === 'PGRST204' || error.code === '42703')) {
    ({ error } = await supabase.from('usuarios').insert(profile));
  }
  // Before the email column migration is applied, retry with the base contract.
  if (error && profile.email && (error.code === 'PGRST204' || error.code === '42703') && /email/i.test(error.message)) {
    const withoutEmail = { ...profile };
    delete withoutEmail.email;
    ({ error } = await supabase.from('usuarios').insert(withoutEmail));
  }
  // A duplicate-key error (23505) only means the signup trigger created the
  // row concurrently, which is the expected result.
  if (error && error.code !== '23505') throw error;
}

async function loadProfile(user: User): Promise<Profile> {
  let { data, error } = await readProfile(user.id);
  if (!data) {
    // Repair a missing public profile through a server-side function that only
    // permits public signup roles, including accounts created before the trigger.
    const repair = await supabase.rpc('ecopillco_ensure_public_profile');
    if (!repair.error) ({ data, error } = await readProfile(user.id));
  }
  if (!data) {
    // The trigger may not be installed for a legacy account. Create the default
    // profile from the authenticated session; RLS only accepts id = auth.uid()
    // and citizen profiles, so this cannot grant driver or admin access.
    try {
      await createProfile(user);
    } catch {
      // A read below reports the friendly error if RLS or the table is missing.
    }
    ({ data, error } = await readProfile(user.id));
  }
  if (error || !data) throw new Error(PROFILE_ERROR);
  const role = normalizeRole(data.rol);
  if (!role) throw new Error('Tu cuenta no tiene un rol habilitado. Contacta a la administración.');
  if ((data as { activo?: boolean | null }).activo === false) throw new Error(SUSPENDED_PROFILE_ERROR);
  const permissions = normalizePermissions((data as { permisos?: unknown }).permisos, role);
  const rawRole = String((data as { rol?: unknown }).rol || '').trim().toLowerCase();
  const isCrew = rawRole === 'cuadrilla' || rawRole === 'cuadrillero' || rawRole === 'cuadrilleros';
  return {
    id: user.id,
    role,
    name: data.nombre || 'Vecino',
    email: user.email?.trim() || undefined,
    permissions,
    ...(isCrew ? { displayRole: 'Cuadrilla' } : {}),
  };
}

type AdminSignInResult =
  | { profile: Profile }
  | { roleError: string }
  | { authError: unknown };

/**
 * Real Supabase sign-in for the desktop panel. Only accounts whose `usuarios.rol`
 * is administrative are accepted. A valid Auth session is what allows Module 3
 * writes to pass RLS.
 */
async function signInRemoteAdmin(email: string, password: string): Promise<AdminSignInResult> {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { authError: error };
    try {
      const profile = await loadProfile(data.user);
      if (profile.role !== 'administrativo' && profile.role !== 'supervisor') {
        await supabase.auth.signOut().catch(() => undefined);
        return { roleError: 'Esta cuenta existe, pero no tiene rol administrativo ni supervisor. La administración debe asignarle un rol interno en la tabla usuarios para entrar al panel.' };
      }
      return { profile };
    } catch (profileError) {
      await supabase.auth.signOut().catch(() => undefined);
      return { roleError: profileError instanceof Error ? profileError.message : PROFILE_ERROR };
    }
  } catch (error) {
    return { authError: error };
  }
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<{ email: string; role?: Role; demo?: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    // Si la restauración de la sesión tarda o se queda esperando red, liberamos
    // la pantalla de carga para que la app abra en el inicio de sesión.
    const failSafe = setTimeout(() => { if (active) setReady(true); }, 7000);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) setProfile(null);
    });
    void (async () => {
      try {
        // Una sesión real de Supabase tiene prioridad: es la que permite
        // escribir las asignaciones del Módulo 3 con RLS.
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (data.session) {
          const next = await loadProfile(data.session.user);
          // Una cuenta del panel puede haber entrado como conductor o
          // ciudadano desde el celular. Se recuerda esa elección para no volver
          // al panel cada vez que se abre la app.
          const viewRole = isPanelRole(next.role) ? await readViewRole(next.id) : null;
          if (active) setProfile(viewRole ? { ...next, role: viewRole } : next);
          return;
        }
        // Respaldo local de demostración (sin JWT).
        const stored = await AsyncStorage.getItem(ADMIN_STORAGE_KEY);
        if (stored && active) setProfile(ADMIN_PROFILE);
      } catch {
        if (active) setProfile(null);
      } finally {
        clearTimeout(failSafe);
        if (active) setReady(true);
      }
    })();
    return () => { active = false; clearTimeout(failSafe); subscription.unsubscribe(); };
  }, []);

  const signIn = async (email: string, password: string, selectedRole?: Role): Promise<SignInResult> => {
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) throw new Error(signInError(error));
    // La cuadrilla reutiliza el acceso del conductor, con la misma verificación 2FA.
    const expectedRole = selectedRole === 'cuadrilla' ? 'conductor' : selectedRole;
    try {
      // Valida rol y estado antes de enviar el código: una cuenta suspendida
      // no debe recibir el paso de 2FA.
      const next = await loadProfile(data.user);
      const panelAccount = isPanelRole(next.role);
      // Una cuenta del panel puede entrar a la app móvil como ciudadano o
      // conductor con el mismo correo. Las demás cuentas deben elegir su rol real.
      if (expectedRole && next.role !== expectedRole && !panelAccount) {
        throw new Error('El perfil seleccionado no coincide con tu cuenta. Selecciona tu rol asignado para continuar.');
      }
      const requestedRole: Role = expectedRole ?? next.role;
      const mobileView = panelAccount && isMobileRole(requestedRole) && requestedRole !== next.role
        ? requestedRole
        : null;
      // Solo las cuentas operativas (conductor/cuadrilla) y del panel
      // (administrativo/supervisor) confirman con un código al correo.
      // El ciudadano entra directo con su correo y contraseña.
      const requiresCode = next.role === 'conductor' || isPanelRole(next.role);
      if (requiresCode) {
        await sendEmailCode(normalizedEmail);
        setPending({ email: normalizedEmail, role: requestedRole });
        return { status: 'code_sent', email: normalizedEmail };
      }
      await AsyncStorage.removeItem(ADMIN_STORAGE_KEY);
      resetCampaignSession();
      await writeViewRole(next.id, mobileView);
      setProfile(mobileView ? { ...next, role: mobileView } : next);
      return { status: 'ok' };
    } catch (codeError) {
      await supabase.auth.signOut().catch(() => undefined);
      throw codeError;
    }
  };

  const signInAsAdmin = async (email: string, password: string): Promise<SignInResult> => {
    const cleanEmail = email.trim().toLowerCase();
    const demoCredentials = cleanEmail === ADMIN_EMAIL && password === ADMIN_PASSWORD;

    // 1) Cuenta real de Supabase: crea un JWT para el panel y el Módulo 3.
    const remote = await signInRemoteAdmin(cleanEmail, password);
    if ('profile' in remote) {
      // La contraseña y el rol son correctos, pero el panel no se abre todavía:
      // se cierra la sesión de contraseña y se exige el código enviado al correo.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      try {
        await sendEmailCode(cleanEmail);
      } catch (codeError) {
        throw codeError;
      }
      setPending({ email: cleanEmail, role: 'administrativo' });
      return { status: 'code_sent', email: cleanEmail };
    }
    if ('roleError' in remote) throw new Error(remote.roleError);

    // 2) Respaldo local de demostración, solo con las credenciales configuradas.
    // También exige el código por correo: si la cuenta demo aún no existe en
    // Supabase Auth, se crea al enviar el código y este confirma el correo.
    if (!demoCredentials) {
      const error = remote.authError as { code?: string; status?: number; message?: string; name?: string } | null;
      if (error) throw new Error(signInError(error));
      throw new Error('Correo o contraseña de administrador incorrectos. Verifica los datos e inténtalo otra vez.');
    }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    try {
      await sendEmailCode(cleanEmail, true);
    } catch (codeError) {
      throw codeError;
    }
    setPending({ email: cleanEmail, role: 'administrativo', demo: true });
    return { status: 'code_sent', email: cleanEmail };
  };

  /** Segundo paso: valida el código enviado al correo y abre la sesión. */
  const verifyCode = async (code: string) => {
    if (!pending) throw new Error('Vuelve a iniciar sesión para recibir un código nuevo.');
    const token = code.replace(/\D/g, '');
    if (token.length < 6) throw new Error('Escribe el código de 6 dígitos que enviamos a tu correo.');
    const { data, error } = await supabase.auth.verifyOtp({ email: pending.email, token, type: 'email' });
    if (error || !data.user) {
      if (error?.status === 429 || error?.code === 'over_request_rate_limit') {
        throw new Error('Demasiados intentos. Espera unos minutos antes de volver a probar.');
      }
      throw new Error('El código no es correcto o ya venció. Revisa tu correo o solicita uno nuevo.');
    }
    if (pending.demo) {
      // El código fue validado. La demo sigue siendo local (igual que antes),
      // así que se cierra la sesión de Supabase y se conserva el acceso local.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      await AsyncStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(ADMIN_PROFILE));
      setPending(null);
      setProfile(ADMIN_PROFILE);
      return;
    }
    const next = await loadProfile(data.user);
    const requestedRole = pending.role;
    const mobileView = isPanelRole(next.role) && isMobileRole(requestedRole) && requestedRole !== next.role
      ? requestedRole
      : null;
    await AsyncStorage.removeItem(ADMIN_STORAGE_KEY);
    await writeViewRole(next.id, mobileView);
    setPending(null);
    setProfile(mobileView ? { ...next, role: mobileView } : next);
  };

  /** Cancela el segundo paso y cierra la sesión temporal abierta por la contraseña. */
  const cancelCode = async () => {
    setPending(null);
    await supabase.auth.signOut().catch(() => undefined);
  };

  const resetSession = async () => {
    if (profile?.id) await writeViewRole(profile.id, null);
    await AsyncStorage.removeItem(ADMIN_STORAGE_KEY).catch(() => undefined);
    setPending(null);
    resetCampaignSession();
    setProfile(null);
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut().catch((cause: unknown) => ({
      error: cause as { message?: string } | null,
    }));
    if (error && profile?.id !== ADMIN_PROFILE.id) throw new Error('No se pudo cerrar la sesión. Inténtalo otra vez.');
    await resetSession();
  };
  return <SessionContext.Provider value={{ profile, ready, pendingEmail: pending?.email ?? null, signIn, signInAsAdmin, verifyCode, cancelCode, signOut, resetSession }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is required');
  return value;
}

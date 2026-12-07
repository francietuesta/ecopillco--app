import { normalizePermissions, type Permission } from '@/lib/permissions';
import { DEMO_USERS } from '@/lib/demo-admin';
import { supabase } from '@/lib/supabase';

/**
 * Cuentas reales de EcoPillco desde el panel administrativo.
 *
 * Las altas, bajas, cambios de rol, suspensiones y restablecimientos de
 * contraseña se ejecutan en Supabase (funciones `ecopillco_admin_*` de la
 * migración 202611240005_admin_user_accounts.sql). Esas funciones exigen que
 * quien llama tenga rol administrativo y escriben directamente en Supabase Auth,
 * por eso las credenciales creadas sirven de inmediato en el inicio de sesión
 * del panel y de la app del conductor.
 */

export type ManagedRole = 'ciudadano' | 'conductor' | 'cuadrilla' | 'administrativo' | 'supervisor';

export type ManagedUser = {
  id: string;
  nombre: string;
  email: string;
  rol: ManagedRole;
  activo: boolean;
  permisos: Permission[];
  /** Administrador protegido: no se puede eliminar, suspender ni degradar. */
  protegido: boolean;
  /** Datos que el ciudadano registra al crear su cuenta. */
  dni: string | null;
  fechaNacimiento: string | null;
  telefono: string | null;
  departamento: string | null;
  provincia: string | null;
  distrito: string | null;
};

/** Cuentas administrativas que el panel no puede eliminar ni modificar. */
export const PROTECTED_ADMIN_EMAILS = ['yespinoc@gmail.com', 'francietuesta1@gmail.com'];

export type NewManagedUser = {
  nombre: string;
  email: string;
  password: string;
  rol: ManagedRole;
};

export const MANAGED_ROLES: {
  id: ManagedRole; label: string; detail: string; icon: string;
}[] = [
  { id: 'conductor', label: 'Conductor', detail: 'App de campo · 2FA por correo', icon: '🚛' },
  { id: 'cuadrilla', label: 'Cuadrilla', detail: 'App del conductor · 2FA por correo', icon: '👷' },
  { id: 'supervisor', label: 'Supervisor', detail: 'Panel operativo · 2FA por correo', icon: '📋' },
  { id: 'administrativo', label: 'Administrativo', detail: 'Panel completo · 2FA por correo', icon: '🏛️' },
  { id: 'ciudadano', label: 'Ciudadano', detail: 'Portal ciudadano', icon: '👤' },
];

export function roleMeta(role: string) {
  const normalized = role.trim().toLowerCase();
  const id: ManagedRole = normalized === 'conductor' || normalized === 'recolector'
    ? 'conductor'
    : normalized === 'cuadrilla' || normalized === 'cuadrillero' || normalized === 'cuadrilleros'
      ? 'cuadrilla'
      : normalized === 'supervisor' || normalized === 'supervisora'
        ? 'supervisor'
        : ['admin', 'administrador', 'administrativo'].includes(normalized) ? 'administrativo' : 'ciudadano';
  return MANAGED_ROLES.find((item) => item.id === id)!;
}

/** Correos de referencia para las cuentas de demostración del panel. */
const DEMO_EMAILS: Record<string, string> = {
  'demo-user-1': 'ana.torres@ecopillco.demo',
  'demo-user-2': 'luis.quispe@ecopillco.demo',
  'demo-user-3': 'maria.salazar@ecopillco.demo',
  'demo-user-4': 'jorge.ramos@ecopillco.demo',
  'demo-user-5': 'lucia.paredes@ecopillco.demo',
  'demo-user-6': 'carlos.mendoza@ecopillco.demo',
};

/**
 * Cuentas de demostración que ya traen un rol asignado. Se muestran cuando la
 * sesión no puede leer la tabla `usuarios` (acceso local sin JWT o RLS), para
 * que «Usuarios y Roles» nunca quede vacío.
 */
export const DEMO_MANAGED_USERS: ManagedUser[] = DEMO_USERS.map((user) => {
  const role = roleMeta(user.rol).id;
  return {
    id: user.id,
    nombre: user.nombre,
    email: DEMO_EMAILS[user.id] ?? '',
    rol: role,
    activo: user.activo !== false,
    permisos: normalizePermissions(undefined, role),
    protegido: false,
    dni: null,
    fechaNacimiento: null,
    telefono: null,
    departamento: null,
    provincia: null,
    distrito: null,
  };
});

const ERROR_MESSAGES: Record<string, string> = {
  NO_AUTORIZADO: 'Tu cuenta no tiene permisos de administrador para gestionar usuarios.',
  CUENTA_SUSPENDIDA: 'Tu cuenta administrativa está suspendida. Pide a otro administrador que la reactive.',
  CORREO_INVALIDO: 'Escribe un correo electrónico válido.',
  CORREO_YA_REGISTRADO: 'Ya existe una cuenta con ese correo electrónico.',
  CONTRASENA_CORTA: 'La contraseña debe tener al menos 8 caracteres.',
  NOMBRE_INVALIDO: 'Escribe el nombre completo (máximo 150 caracteres).',
  ROL_INVALIDO: 'Selecciona un rol válido.',
  ACCION_SOBRE_TI_MISMO: 'No puedes suspender, eliminar ni quitarte el rol de administrador a ti mismo.',
  ULTIMO_ADMINISTRADOR: 'Debe quedar al menos un administrador activo en el distrito.',
  ADMIN_PROTEGIDO: 'Esta cuenta es un administrador protegido: no se puede eliminar, suspender ni cambiar de rol.',
  TIENE_REGISTROS: 'Ese conductor ya tiene pesajes o tipificaciones registradas. Suspéndelo en lugar de eliminarlo para no perder el historial.',
  USUARIO_NO_ENCONTRADO: 'La cuenta ya no existe. Actualiza la lista.',
};

/** Traduce los mensajes de las funciones de Supabase a texto para el panel. */
function describeError(error: unknown): string {
  const source = error as { message?: string; details?: string; hint?: string; code?: string } | null;
  const raw = [source?.message, source?.details, source?.hint].filter(Boolean).join(' ');
  const key = Object.keys(ERROR_MESSAGES).find((candidate) => raw.includes(candidate));
  if (key) return ERROR_MESSAGES[key];
  if (source?.code === 'PGRST202' || source?.code === '42883' || /could not find the function|does not exist/i.test(raw)) {
    return 'Falta aplicar la migración 202611240005_admin_user_accounts.sql en Supabase (SQL Editor). Hasta entonces el panel no puede crear cuentas.';
  }
  if (source?.code === '42501' || /permission denied|no autorizado/i.test(raw)) {
    return 'Supabase rechazó la operación. Verifica que tu cuenta siga teniendo rol administrativo activo.';
  }
  return 'No se pudo completar la operación. Revisa tu conexión e inténtalo otra vez.';
}

function readableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function mapUser(row: Record<string, unknown>): ManagedUser {
  const email = String(row.email || '');
  return {
    id: String(row.id),
    nombre: String(row.nombre || 'Sin nombre'),
    email,
    rol: roleMeta(String(row.rol || 'ciudadano')).id,
    activo: row.activo !== false,
    permisos: normalizePermissions(row.permisos, String(row.rol || 'ciudadano')),
    protegido: PROTECTED_ADMIN_EMAILS.includes(email.trim().toLowerCase()),
    dni: readableText(row.dni),
    fechaNacimiento: readableText(row.fecha_nacimiento),
    telefono: readableText(row.telefono),
    departamento: readableText(row.departamento),
    provincia: readableText(row.provincia),
    distrito: readableText(row.distrito),
  };
}

const BASE_COLUMNS = 'id, nombre, email, rol, activo, permisos';
const LEGACY_COLUMNS = 'id, nombre, email, rol, activo';
const CITIZEN_COLUMNS = `${BASE_COLUMNS}, dni, fecha_nacimiento, telefono, departamento, provincia, distrito`;

export async function fetchManagedUsers(): Promise<ManagedUser[]> {
  const full = await supabase
    .from('usuarios')
    .select(CITIZEN_COLUMNS)
    .order('nombre', { ascending: true });
  let data = full.data as Record<string, unknown>[] | null;
  let error = full.error;

  // La migración con los datos del ciudadano o con permisos puede no estar aplicada.
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const base = await supabase
      .from('usuarios')
      .select(BASE_COLUMNS)
      .order('nombre', { ascending: true });
    data = base.data as Record<string, unknown>[] | null;
    error = base.error;
  }
  if (error && (error.code === '42703' || error.code === 'PGRST204')) {
    const legacy = await supabase
      .from('usuarios')
      .select(LEGACY_COLUMNS)
      .order('nombre', { ascending: true });
    data = legacy.data as Record<string, unknown>[] | null;
    error = legacy.error;
  }
  if (error) throw error;
  return (data || []).map((row) => mapUser(row));
}

export type ManagedUsersLoad = { users: ManagedUser[]; demo: boolean };

/**
 * Cuentas para «Usuarios y Roles» con respaldo de demostración.
 *
 * El acceso local del panel no tiene JWT de Supabase y la tabla `usuarios`
 * exige ser administrador autenticado, así que la consulta puede fallar o
 * volver vacía. En ese caso se listan las cuentas de demostración ya asignadas
 * y la sección lo advierte, en lugar de mostrarse en blanco.
 */
export async function loadManagedUsers(): Promise<ManagedUsersLoad> {
  try {
    const users = await fetchManagedUsers();
    if (users.length) return { users, demo: false };
  } catch {
    // RLS sin sesión real o migración pendiente: se usa el respaldo local.
  }
  return { users: DEMO_MANAGED_USERS, demo: true };
}

export async function createManagedUser(input: NewManagedUser): Promise<string> {
  const { data, error } = await supabase.rpc('ecopillco_admin_create_user', {
    p_email: input.email.trim().toLowerCase(),
    p_password: input.password,
    p_nombre: input.nombre.trim(),
    p_rol: input.rol,
  });
  if (error) throw new Error(describeError(error));
  return String(data ?? '');
}

export async function deleteManagedUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_admin_delete_user', { p_user_id: userId });
  if (error) throw new Error(describeError(error));
}

export async function setManagedUserRole(userId: string, role: ManagedRole): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_admin_set_role', { p_user_id: userId, p_rol: role });
  if (error) throw new Error(describeError(error));
}

export async function setManagedUserActive(userId: string, active: boolean): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_admin_set_active', { p_user_id: userId, p_activo: active });
  if (error) throw new Error(describeError(error));
}

export async function resetManagedUserPassword(userId: string, password: string): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_admin_reset_password', { p_user_id: userId, p_password: password });
  if (error) throw new Error(describeError(error));
}

export async function setManagedUserPermissions(userId: string, permissions: string[]): Promise<void> {
  const { error } = await supabase.rpc('ecopillco_admin_set_permissions', {
    p_user_id: userId,
    p_permisos: permissions,
  });
  if (error) throw new Error(describeError(error));
}

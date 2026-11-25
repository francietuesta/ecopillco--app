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

export type ManagedRole = 'ciudadano' | 'conductor' | 'administrativo';

export type ManagedUser = {
  id: string;
  nombre: string;
  email: string;
  rol: ManagedRole;
  activo: boolean;
};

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
  { id: 'administrativo', label: 'Administrativo', detail: 'Panel de escritorio · 2FA por correo', icon: '🏛️' },
  { id: 'ciudadano', label: 'Ciudadano', detail: 'Portal ciudadano', icon: '👤' },
];

export function roleMeta(role: string) {
  const normalized = role.trim().toLowerCase();
  const id: ManagedRole = normalized === 'conductor' || normalized === 'recolector'
    ? 'conductor'
    : ['admin', 'administrador', 'administrativo'].includes(normalized) ? 'administrativo' : 'ciudadano';
  return MANAGED_ROLES.find((item) => item.id === id)!;
}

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

function mapUser(row: Record<string, unknown>): ManagedUser {
  return {
    id: String(row.id),
    nombre: String(row.nombre || 'Sin nombre'),
    email: String(row.email || ''),
    rol: roleMeta(String(row.rol || 'ciudadano')).id,
    activo: row.activo !== false,
  };
}

export async function fetchManagedUsers(): Promise<ManagedUser[]> {
  const { data, error } = await supabase
    .from('usuarios')
    .select('id, nombre, email, rol, activo')
    .order('nombre', { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => mapUser(row as Record<string, unknown>));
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

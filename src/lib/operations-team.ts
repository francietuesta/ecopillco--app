import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

/**
 * Equipo operativo del distrito.
 *
 * Registra al personal de recolección con su celular, el vehículo que opera y
 * si es titular, auxiliar o cumple ambos roles. Supabase es la fuente principal
 * (`equipo_operativo`); si la tabla o la conexión no están disponibles, la
 * información se conserva en el dispositivo para no perder el trabajo del
 * administrador.
 */

export type TeamRole = 'titular' | 'auxiliar' | 'titular_auxiliar';

export const TEAM_ROLES: {
  id: TeamRole; label: string; icon: string; tone: 'green' | 'blue' | 'amber'; detail: string;
}[] = [
  { id: 'titular', label: 'Titular', icon: '🚛', tone: 'green', detail: 'Responsable del vehículo y del recorrido.' },
  { id: 'auxiliar', label: 'Auxiliar', icon: '🧑‍🤝‍🧑', tone: 'blue', detail: 'Apoya al titular durante la recolección.' },
  { id: 'titular_auxiliar', label: 'Titular y auxiliar', icon: '🔁', tone: 'amber', detail: 'Puede cubrir ambos roles según la jornada.' },
];

export type TeamMember = {
  id: string;
  nombre: string;
  celular: string;
  vehiculo: string;
  rol: TeamRole;
  activo: boolean;
  updatedAt: string;
};

export type TeamSource = 'supabase' | 'local' | 'demo';

export type TeamDraft = {
  nombre: string;
  celular: string;
  vehiculo: string;
  rol: TeamRole;
};

export type TeamMutation = {
  members: TeamMember[];
  member: TeamMember;
  mode: 'supabase' | 'local';
};

const TABLE = 'equipo_operativo';
const CACHE_KEY = 'ecopillco:equipo-operativo:v1';

/** Datos iniciales entregados por la municipalidad. */
export const DEMO_TEAM: TeamMember[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    nombre: 'YENSON GUTIERREZ ROMERO',
    celular: '967 758 396',
    vehiculo: 'CAMION HINNO EAF-022',
    rol: 'titular',
    activo: true,
    updatedAt: '2026-11-26T13:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    nombre: 'ENER GOMEZ RIVERA',
    celular: '931 690 523',
    vehiculo: 'CAMION JACC – ARP-764',
    rol: 'titular',
    activo: true,
    updatedAt: '2026-11-26T13:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444403',
    nombre: 'ANTOFELIX CHAMORRO ESPINOZA',
    celular: '962 303 478',
    vehiculo: 'TRIMOTO YANSUMI EX1711',
    rol: 'titular_auxiliar',
    activo: true,
    updatedAt: '2026-11-26T13:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444404',
    nombre: 'WILLIM JUANCHO ABEL',
    celular: '925 349 875',
    vehiculo: 'TRIMOTO YANSUMI EX1711',
    rol: 'auxiliar',
    activo: true,
    updatedAt: '2026-11-26T13:00:00.000Z',
  },
];

export function teamRoleMeta(role: TeamRole) {
  return TEAM_ROLES.find((item) => item.id === role) ?? TEAM_ROLES[0];
}

export function teamRoleLabel(role: TeamRole): string {
  return teamRoleMeta(role).label;
}

function normalizeRole(value: unknown): TeamRole {
  if (value === 'auxiliar') return 'auxiliar';
  if (value === 'titular_auxiliar') return 'titular_auxiliar';
  return 'titular';
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeMember(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id || localId()),
    nombre: String(row.nombre ?? row.name ?? '').trim() || 'Sin nombre',
    celular: String(row.celular ?? row.telefono ?? '').trim(),
    vehiculo: String(row.vehiculo ?? row.vehicle ?? '').trim(),
    rol: normalizeRole(row.rol ?? row.role),
    activo: row.activo === undefined ? true : Boolean(row.activo),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
  };
}

function sortTeam(members: TeamMember[]): TeamMember[] {
  return [...members]
    .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre))
    .slice(0, 200);
}

async function readCache(): Promise<TeamMember[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return sortTeam(parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(normalizeMember));
  } catch {
    return null;
  }
}

async function writeCache(members: TeamMember[]): Promise<void> {
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(sortTeam(members)));
}

async function fetchRemote(): Promise<TeamMember[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('id, nombre, celular, vehiculo, rol, activo, updated_at')
      .order('nombre', { ascending: true })
      .limit(200);
    if (error || !data) return null;
    return sortTeam(data.map((row) => normalizeMember(row as Record<string, unknown>)));
  } catch {
    return null;
  }
}

export async function loadTeam(): Promise<{ members: TeamMember[]; source: TeamSource }> {
  const [remote, cached] = await Promise.all([fetchRemote(), readCache()]);
  if (remote) {
    await writeCache(remote).catch(() => undefined);
    return { members: remote, source: 'supabase' };
  }
  if (cached) return { members: cached, source: 'local' };
  const seeded = sortTeam(DEMO_TEAM);
  await writeCache(seeded).catch(() => undefined);
  return { members: seeded, source: 'demo' };
}

/** Datos del formulario listos para insertar o actualizar. */
export function teamDraftFrom(member: TeamMember): TeamDraft {
  return {
    nombre: member.nombre,
    celular: member.celular,
    vehiculo: member.vehiculo,
    rol: member.rol,
  };
}

export function validateTeamDraft(draft: TeamDraft): string | null {
  const nombre = draft.nombre.trim();
  if (nombre.length < 3) return 'Escribe el nombre completo de la persona.';
  if (nombre.length > 150) return 'El nombre no puede superar los 150 caracteres.';
  const digits = draft.celular.replace(/\D/g, '');
  if (!digits) return 'Escribe el número de celular.';
  if (digits.length < 6 || digits.length > 15) return 'El celular debe tener entre 6 y 15 dígitos.';
  if (!draft.vehiculo.trim()) return 'Indica el vehículo o la unidad que opera.';
  if (draft.vehiculo.trim().length > 120) return 'El vehículo no puede superar los 120 caracteres.';
  return null;
}

function toRow(member: TeamMember) {
  return {
    id: member.id,
    nombre: member.nombre,
    celular: member.celular,
    vehiculo: member.vehiculo,
    rol: member.rol,
    activo: member.activo,
    updated_at: member.updatedAt,
  };
}

/** Crea o actualiza a un integrante del equipo operativo. */
export async function saveTeamMember(
  id: string | null,
  draft: TeamDraft,
  current: TeamMember[],
): Promise<TeamMutation> {
  const problem = validateTeamDraft(draft);
  if (problem) throw new Error(problem);
  const existing = id ? current.find((item) => item.id === id) : undefined;
  const member: TeamMember = {
    id: id || localId(),
    nombre: draft.nombre.trim(),
    celular: draft.celular.trim(),
    vehiculo: draft.vehiculo.trim(),
    rol: draft.rol,
    activo: existing?.activo ?? true,
    updatedAt: new Date().toISOString(),
  };
  const members = sortTeam([member, ...current.filter((item) => item.id !== member.id)]);
  await writeCache(members).catch(() => undefined);
  try {
    const { error } = await supabase.from(TABLE).upsert(toRow(member), { onConflict: 'id' });
    if (!error) return { members, member, mode: 'supabase' };
  } catch {
    // Sin conexión o sin tabla: queda la copia local.
  }
  return { members, member, mode: 'local' };
}

/** Da de baja o reactiva a un integrante sin borrar su registro. */
export async function setTeamMemberActive(
  id: string,
  activo: boolean,
  current: TeamMember[],
): Promise<{ members: TeamMember[]; mode: 'supabase' | 'local' }> {
  const members = sortTeam(current.map((item) => item.id === id
    ? { ...item, activo, updatedAt: new Date().toISOString() }
    : item));
  await writeCache(members).catch(() => undefined);
  try {
    const { error } = await supabase.from(TABLE).update({ activo, updated_at: new Date().toISOString() }).eq('id', id);
    if (!error) return { members, mode: 'supabase' };
  } catch {
    // Copia local.
  }
  return { members, mode: 'local' };
}

/** Quita definitivamente a un integrante del equipo operativo. */
export async function removeTeamMember(
  id: string,
  current: TeamMember[],
): Promise<{ members: TeamMember[]; mode: 'supabase' | 'local' }> {
  const members = current.filter((item) => item.id !== id);
  await writeCache(members).catch(() => undefined);
  try {
    const { error } = await supabase.from(TABLE).delete().eq('id', id);
    if (!error) return { members, mode: 'supabase' };
  } catch {
    // Copia local.
  }
  return { members, mode: 'local' };
}

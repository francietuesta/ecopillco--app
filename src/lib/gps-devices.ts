import AsyncStorage from '@react-native-async-storage/async-storage';
import { REAL_ROUTES } from '@/lib/route-catalog';
import type { RouteAssignment } from '@/lib/route-assignments';
import { supabase } from '@/lib/supabase';

/* ---------------------------------------------------------------------------
 * Módulo 1 · Rastreadores GPS (IMEI ↔ placa ↔ ruta).
 *
 * La tabla `dispositivos_gps` guarda el IMEI del rastreador, la placa del
 * vehículo (`vehiculo`) y la ruta a la que reporta (`ruta_id`). El receptor
 * (Traccar o el gateway propio) usa esa relación para publicar la posición en
 * `posiciones_flota` con `fuente = 'rastreador'`. Desde el panel se puede
 * cambiar la ruta de cada placa manteniendo fijo su IMEI.
 * ------------------------------------------------------------------------- */

export type GpsDevice = {
  id: string;
  imei: string;
  /** Placa o código del vehículo (`vehiculo`). */
  plate: string;
  /** Ruta a la que reporta, por ejemplo `ruta-1`; null si aún no tiene. */
  routeId: string | null;
  active: boolean;
  updatedAt: string;
};

export type GpsDeviceSource = 'supabase' | 'local' | 'demo';

export type GpsRouteOption = {
  id: string;
  label: string;
  service?: 'general' | 'segregacion';
};

const STORAGE_KEY = 'ecopillco.gps-devices:v1';
const TABLE = 'dispositivos_gps';

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeDevice(row: Record<string, unknown>): GpsDevice {
  const rawRoute = row.ruta_id ?? row.routeId;
  const rawActive = row.activo ?? row.active;
  return {
    id: text(row.id),
    imei: text(row.imei).replace(/\D/g, ''),
    plate: text(row.vehiculo ?? row.plate).trim(),
    routeId: typeof rawRoute === 'string' && rawRoute.trim() ? rawRoute.trim() : null,
    active: rawActive === undefined ? true : Boolean(rawActive),
    updatedAt: text(row.updated_at ?? row.updatedAt, new Date().toISOString()),
  };
}

async function readLocal(): Promise<GpsDevice[] | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeDevice(row))
      .filter((item) => !!item.id);
  } catch {
    return null;
  }
}

async function writeLocal(list: GpsDevice[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 500)));
}

export async function fetchRemoteGpsDevices(): Promise<GpsDevice[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('vehiculo', { ascending: true });
    if (error || !data) return null;
    return data
      .map((row) => normalizeDevice(row as Record<string, unknown>))
      .filter((item) => !!item.id);
  } catch {
    return null;
  }
}

export async function loadGpsDevices(): Promise<{ devices: GpsDevice[]; source: GpsDeviceSource }> {
  const local = await readLocal();
  const remote = await fetchRemoteGpsDevices();
  if (remote) {
    await writeLocal(remote).catch(() => undefined);
    return { devices: remote, source: 'supabase' };
  }
  if (local) return { devices: local, source: 'local' };
  return { devices: [], source: 'demo' };
}

export type ChangeDeviceRouteResult = {
  devices: GpsDevice[];
  device: GpsDevice;
  /** Otros equipos activos que quedaron sin ruta porque ocupaban la misma. */
  released: GpsDevice[];
  synced: boolean;
};

/**
 * Cambia la ruta de una placa dejando intacto su IMEI. Como la tabla admite un
 * solo rastreador activo por ruta (`dispositivos_gps_ruta_activa_unica`),
 * primero libera al equipo que ocupaba la ruta destino.
 */
export async function changeGpsDeviceRoute(
  deviceId: string,
  routeId: string | null,
  current: GpsDevice[],
): Promise<ChangeDeviceRouteResult> {
  const target = current.find((item) => item.id === deviceId);
  if (!target) throw new Error('Rastreador no encontrado.');
  const nextRouteId = routeId && routeId.trim() ? routeId.trim() : null;
  const released = nextRouteId
    ? current.filter((item) => item.id !== deviceId && item.active && item.routeId === nextRouteId)
    : [];
  const releasedIds = new Set(released.map((item) => item.id));
  const now = new Date().toISOString();
  const updated = current.map((item) => {
    if (item.id === deviceId) return { ...item, routeId: nextRouteId, active: true, updatedAt: now };
    if (releasedIds.has(item.id)) return { ...item, routeId: null, updatedAt: now };
    return item;
  });
  await writeLocal(updated).catch(() => undefined);

  let synced = true;
  try {
    for (const other of released) {
      const { error } = await supabase.from(TABLE).update({ ruta_id: null }).eq('id', other.id);
      if (error) throw error;
    }
    const { error } = await supabase
      .from(TABLE)
      .update({ ruta_id: nextRouteId, activo: true })
      .eq('id', deviceId);
    if (error) throw error;
  } catch {
    synced = false;
  }

  return {
    devices: updated,
    device: updated.find((item) => item.id === deviceId) ?? target,
    released,
    synced,
  };
}

/** Opciones de ruta para el selector de placas; crece cuando se agregan rutas. */
export function deviceRouteOptions(assignments: RouteAssignment[], devices: GpsDevice[]): GpsRouteOption[] {
  const byId = new Map<string, GpsRouteOption>();

  for (const route of REAL_ROUTES) {
    byId.set(route.id, { id: route.id, label: route.code, service: route.service });
  }

  // La programación manda: si una ruta cambió de nombre o es nueva, aparece con
  // su nombre actual. Si hay varias asignaciones para la misma ruta, gana la
  // más reciente.
  const assignmentDate = new Map<string, string>();
  for (const assignment of assignments) {
    if (!assignment.active) continue;
    const id = assignment.routeId;
    const previous = assignmentDate.get(id);
    if (previous && previous > assignment.updatedAt) continue;
    assignmentDate.set(id, assignment.updatedAt);
    const catalog = REAL_ROUTES.find((route) => route.id === id);
    byId.set(id, {
      id,
      label: assignment.routeName.trim() || catalog?.code || id,
      service: assignment.service,
    });
  }

  // Una ruta ya guardada en un rastreador nunca debe desaparecer del selector.
  for (const device of devices) {
    if (device.routeId && !byId.has(device.routeId)) {
      byId.set(device.routeId, { id: device.routeId, label: device.routeId });
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const numberA = Number(/^ruta-(\d+)$/i.exec(a.id)?.[1] ?? Number.POSITIVE_INFINITY);
    const numberB = Number(/^ruta-(\d+)$/i.exec(b.id)?.[1] ?? Number.POSITIVE_INFINITY);
    if (numberA !== numberB) return numberA - numberB;
    return a.label.localeCompare(b.label, 'es');
  });
}

/** Placa asignada a una ruta (prefiere la del rastreador activo). */
export function devicePlateForRoute(devices: GpsDevice[], routeId: string | null | undefined): string {
  if (!routeId) return '';
  const match = devices.find((item) => item.active && item.routeId === routeId);
  return match ? match.plate || match.imei : '';
}

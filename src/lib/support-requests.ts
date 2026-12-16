import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/storage-upload';
import { safeUploadName } from '@/lib/upload-guard';

/* ---------------------------------------------------------------------------
 * Módulo 7 · Solicitudes de ayuda de los vecinos.
 *
 * Un vecino escribe desde el celular qué necesita y su mensaje aparece en el
 * Centro de ayuda del panel administrativo. Se guarda en `solicitudes_ayuda`;
 * si la tabla todavía no existe, la solicitud queda en este dispositivo y el
 * panel muestra solicitudes de ejemplo para que la bandeja nunca esté vacía.
 * ------------------------------------------------------------------------- */

export type SupportCategory = 'recoleccion' | 'horarios' | 'reportes' | 'app' | 'reclamo' | 'otro';
export type SupportStatus = 'pendiente' | 'en_revision' | 'atendida';
/** Quién escribe la solicitud: separa el Centro de ayuda por tipo de autor. */
export type SupportRole = 'ciudadano' | 'conductor';

export type SupportRequest = {
  id: string;
  usuario_id: string | null;
  nombre: string;
  contacto: string;
  categoria: SupportCategory;
  /** Autor de la solicitud; las filas antiguas se asumen de ciudadanos. */
  rol: SupportRole;
  mensaje: string;
  /** Foto adjunta (URL pública de Supabase o URI local mientras está pendiente). */
  imagen_url: string;
  /** Coordenadas opcionales del punto reportado (por ahora las usa el conductor). */
  latitud: number | null;
  longitud: number | null;
  estado: SupportStatus;
  respuesta: string;
  created_at: string;
  /** True when the row lives only in this device. */
  pending?: boolean;
};

export const SUPPORT_CATEGORIES: { id: SupportCategory; label: string; icon: string }[] = [
  { id: 'recoleccion', label: 'Recolección', icon: '🚛' },
  { id: 'horarios', label: 'Horarios', icon: '🕐' },
  { id: 'reportes', label: 'Reportes', icon: '📍' },
  { id: 'app', label: 'Problema con la app', icon: '📱' },
  { id: 'reclamo', label: 'Reclamo', icon: '⚠️' },
  { id: 'otro', label: 'Otro', icon: '💬' },
];

export const SUPPORT_STATUSES: { id: SupportStatus; label: string; tone: 'amber' | 'blue' | 'green' }[] = [
  { id: 'pendiente', label: 'Pendiente', tone: 'amber' },
  { id: 'en_revision', label: 'En revisión', tone: 'blue' },
  { id: 'atendida', label: 'Atendida', tone: 'green' },
];

export const DEMO_SUPPORT_REQUESTS: SupportRequest[] = [
  {
    id: 'demo-support-1',
    usuario_id: null,
    nombre: 'Lucía Paredes',
    contacto: 'lucia.paredes@correo.com',
    categoria: 'horarios',
    rol: 'ciudadano',
    mensaje: 'Buenas tardes, el camión pasa por mi calle antes de las 6 de la mañana y todavía tengo la basura adentro. ¿Pueden decirme el horario exacto para Cayhuayna?',
    imagen_url: '',
    latitud: null,
    longitud: null,
    estado: 'pendiente',
    respuesta: '',
    created_at: '2026-11-19T18:40:00-05:00',
  },
  {
    id: 'demo-support-2',
    usuario_id: null,
    nombre: 'Rosa Huamán',
    contacto: '987 654 321',
    categoria: 'recoleccion',
    rol: 'ciudadano',
    mensaje: 'En el jirón Los Álamos llevamos tres días sin recolección. Hay bolsas acumuladas en la esquina y ya empieza a oler mal.',
    imagen_url: '',
    latitud: null,
    longitud: null,
    estado: 'pendiente',
    respuesta: '',
    created_at: '2026-11-19T16:15:00-05:00',
  },
  {
    id: 'demo-support-3',
    usuario_id: null,
    nombre: 'Carlos Mendoza',
    contacto: 'carlos.m@correo.com',
    categoria: 'app',
    rol: 'conductor',
    mensaje: 'Cuando intento enviar un reporte con foto, la aplicación se cierra sola. Uso un celular Android. ¿Qué puedo hacer?',
    imagen_url: '',
    latitud: null,
    longitud: null,
    estado: 'en_revision',
    respuesta: '',
    created_at: '2026-11-19T11:05:00-05:00',
  },
  {
    id: 'demo-support-4',
    usuario_id: null,
    nombre: 'María Salazar',
    contacto: 'maria.salazar@correo.com',
    categoria: 'reportes',
    rol: 'conductor',
    mensaje: 'Registré un punto crítico frente al mercado hace una semana y sigue apareciendo como pendiente. ¿Ya lo revisaron?',
    imagen_url: '',
    latitud: -9.9598,
    longitud: -76.2421,
    estado: 'atendida',
    respuesta: 'El reporte fue validado por la cuadrilla del sector y el punto ya fue limpiado. Gracias por avisar.',
    created_at: '2026-11-18T09:30:00-05:00',
  },
  {
    id: 'demo-support-5',
    usuario_id: null,
    nombre: 'Jorge Ramos',
    contacto: '956 112 233',
    categoria: 'reclamo',
    rol: 'conductor',
    mensaje: 'El camión dejó residuos regados en la Av. Túpac Amaru después de pasar. Solicito que la cuadrilla regrese a limpiar la zona.',
    imagen_url: '',
    latitud: -9.9641,
    longitud: -76.2470,
    estado: 'pendiente',
    respuesta: '',
    created_at: '2026-11-17T17:50:00-05:00',
  },
];

const LOCAL_KEY = 'ecopillco:solicitudes-ayuda';

export function supportCategory(id: string) {
  return SUPPORT_CATEGORIES.find((item) => item.id === id) ?? SUPPORT_CATEGORIES[SUPPORT_CATEGORIES.length - 1];
}

export function supportStatus(id: string) {
  return SUPPORT_STATUSES.find((item) => item.id === id) ?? SUPPORT_STATUSES[0];
}

export function formatRequestDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

function normalize(row: Record<string, unknown>): SupportRequest {
  return {
    id: String(row.id),
    usuario_id: row.usuario_id ? String(row.usuario_id) : null,
    nombre: String(row.nombre || 'Vecino'),
    contacto: String(row.contacto || ''),
    categoria: (row.categoria || 'otro') as SupportCategory,
    rol: row.rol === 'conductor' ? 'conductor' : 'ciudadano',
    mensaje: String(row.mensaje || ''),
    imagen_url: String(row.imagen_url || ''),
    latitud: coordinate(row.latitud, 90),
    longitud: coordinate(row.longitud, 180),
    estado: (row.estado || 'pendiente') as SupportStatus,
    respuesta: String(row.respuesta || ''),
    created_at: String(row.created_at || new Date().toISOString()),
    pending: row.pending === true,
  };
}

/** Lee una coordenada suelta de Supabase y descarta valores fuera de rango. */
function coordinate(value: unknown, limit: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function sortRequests(items: SupportRequest[]) {
  return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function readLocal(): Promise<SupportRequest[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SupportRequest[];
    return Array.isArray(parsed) ? parsed.map((item) => normalize(item)) : [];
  } catch {
    return [];
  }
}

async function writeLocal(items: SupportRequest[]) {
  try {
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(items));
  } catch {
    // Sin almacenamiento disponible: la solicitud se mantiene en memoria.
  }
}

async function fetchRemote(): Promise<SupportRequest[]> {
  const { data, error } = await supabase
    .from('solicitudes_ayuda')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []).map((row) => normalize(row));
}

/**
 * Alerta/incidente enviado por un conductor, tal como lo expone la función
 * pública `ecopillco_driver_incidents` (sin contacto ni usuario_id).
 */
export type DriverIncident = {
  id: string;
  nombre: string;
  categoria: SupportCategory;
  mensaje: string;
  imagen_url: string;
  latitud: number | null;
  longitud: number | null;
  estado: SupportStatus;
  respuesta: string;
  created_at: string;
};

/** Lee las alertas de conductores para mostrarlas en el mapa ciudadano. */
export async function fetchDriverIncidents(): Promise<DriverIncident[]> {
  const { data, error } = await supabase.rpc('ecopillco_driver_incidents');
  if (error) throw error;
  const rows = Array.isArray(data) ? data as Record<string, unknown>[] : [];
  return rows.flatMap((row) => {
    const id = String(row.id || '');
    if (!id) return [];
    const estado = row.estado === 'atendida' || row.estado === 'en_revision'
      ? row.estado
      : 'pendiente';
    return [{
      id,
      nombre: String(row.nombre || 'Equipo de recolección'),
      categoria: supportCategory(String(row.categoria || 'otro')).id,
      mensaje: String(row.mensaje || ''),
      imagen_url: String(row.imagen_url || ''),
      latitud: coordinate(row.latitud, 90),
      longitud: coordinate(row.longitud, 180),
      estado: estado as SupportStatus,
      respuesta: String(row.respuesta || ''),
      created_at: String(row.created_at || new Date().toISOString()),
    }];
  });
}

/**
 * Combina la base remota (o las semillas demo) con los cambios guardados en
 * este dispositivo. Lo local gana, así una respuesta o un estado recién
 * aplicado no desaparece al refrescar.
 */
function mergeWithLocal(base: SupportRequest[], local: SupportRequest[]) {
  const localById = new Map(local.map((item) => [item.id, item]));
  const merged = base.map((item) => {
    const patch = localById.get(item.id);
    return patch ? { ...item, ...patch } : item;
  });
  const extras = local.filter((item) => !base.some((row) => row.id === item.id));
  return sortRequests([...merged, ...extras]);
}

/**
 * Carga la bandeja del administrador: solicitudes remotas + locales. Si
 * Supabase no tiene la tabla, usa solicitudes de demostración como respaldo.
 */
export async function loadSupportRequests(): Promise<{ items: SupportRequest[]; demo: boolean }> {
  const local = await readLocal();
  try {
    const remote = await fetchRemote();
    // El panel con respaldo local (sin JWT) no puede leer por RLS: en ese caso
    // mostramos ejemplos para que la bandeja explique el flujo.
    let signedIn = false;
    try {
      const { data: authData } = await supabase.auth.getSession();
      signedIn = Boolean(authData.session);
    } catch {
      signedIn = false;
    }
    if (!signedIn) return { items: mergeWithLocal(DEMO_SUPPORT_REQUESTS, local), demo: true };
    return { items: mergeWithLocal(remote, local), demo: false };
  } catch {
    return { items: mergeWithLocal(DEMO_SUPPORT_REQUESTS, local), demo: true };
  }
}

/** Solicitudes escritas por el usuario de la sesión, con respuestas del panel. */
export async function loadMySupportRequests(usuarioId?: string | null): Promise<SupportRequest[]> {
  const local = await readLocal();
  const mine = usuarioId ? local.filter((item) => item.usuario_id === usuarioId) : local;
  if (!usuarioId) return sortRequests(mine);
  try {
    const { data, error } = await supabase
      .from('solicitudes_ayuda')
      .select('*')
      .eq('usuario_id', usuarioId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error || !data) return sortRequests(mine);
    return mergeWithLocal(data.map((row) => normalize(row as Record<string, unknown>)), mine);
  } catch {
    return sortRequests(mine);
  }
}

/**
 * Sube la foto adjunta a la solicitud al bucket público `evidencias`. Si el
 * bucket o sus políticas aún no están desplegados, devuelve null y la solicitud
 * se guarda igual (la foto queda solo en el dispositivo).
 */
export async function uploadSupportPhoto(uri: string, userId?: string | null): Promise<string | null> {
  const uploaded = await uploadImage({
    uri,
    bucket: 'evidencias',
    label: 'La foto adjunta',
    path: (extension) => `soporte/${safeUploadName(userId || 'invitado', extension)}`,
  });
  if (uploaded) return uploaded;
  // Respaldo para políticas antiguas del bucket: la primera carpeta debe ser el
  // id del usuario autenticado.
  return uploadImage({
    uri,
    bucket: 'evidencias',
    label: 'La foto adjunta',
    path: (extension) => safeUploadName(userId || 'invitado', extension),
  });
}

export async function createSupportRequest(input: {
  usuarioId?: string | null;
  nombre: string;
  contacto?: string;
  categoria: SupportCategory;
  mensaje: string;
  /** Autor de la solicitud (por defecto, ciudadano). */
  rol?: SupportRole;
  /** URL pública de la foto ya subida. */
  imagenUrl?: string | null;
  /** URI local de la foto, para mostrarla mientras la solicitud es local. */
  imagenLocal?: string | null;
  /** Coordenadas opcionales del punto reportado. */
  coordenadas?: { latitude: number; longitude: number } | null;
}): Promise<{ request: SupportRequest; synced: boolean }> {
  const fallback: SupportRequest = {
    id: `local-${Date.now()}`,
    usuario_id: input.usuarioId || null,
    nombre: input.nombre.trim() || 'Vecino',
    contacto: (input.contacto || '').trim(),
    categoria: input.categoria,
    rol: input.rol === 'conductor' ? 'conductor' : 'ciudadano',
    mensaje: input.mensaje.trim(),
    imagen_url: input.imagenUrl || input.imagenLocal || '',
    latitud: coordinate(input.coordenadas?.latitude, 90),
    longitud: coordinate(input.coordenadas?.longitude, 180),
    estado: 'pendiente',
    respuesta: '',
    created_at: new Date().toISOString(),
    pending: true,
  };

  try {
    const payload = {
      usuario_id: fallback.usuario_id,
      nombre: fallback.nombre,
      contacto: fallback.contacto || null,
      categoria: fallback.categoria,
      rol: fallback.rol,
      mensaje: fallback.mensaje,
      imagen_url: input.imagenUrl || null,
      latitud: fallback.latitud,
      longitud: fallback.longitud,
      estado: 'pendiente',
      created_at: fallback.created_at,
      updated_at: fallback.created_at,
    };
    let { data, error } = await supabase.from('solicitudes_ayuda').insert(payload).select('*').single();
    if (error && (/imagen_url|rol|latitud|longitud/i.test(`${error.message} ${error.details || ''}`))) {
      // La migración que agrega la foto, el rol o las coordenadas aún no se aplicó: guarda lo básico.
      const { usuario_id, nombre, contacto, categoria, mensaje, estado, created_at, updated_at } = payload;
      const retry = await supabase.from('solicitudes_ayuda').insert({
        usuario_id, nombre, contacto, categoria, mensaje, estado, created_at, updated_at,
      }).select('*').single();
      data = retry.data;
      error = retry.error;
    }
    if (error) throw error;
    const normalized = normalize(data);
    const row: Record<string, unknown> = (data || {}) as Record<string, unknown>;
    const request: SupportRequest = {
      ...normalized,
      rol: typeof row.rol === 'string' ? normalized.rol : fallback.rol,
      imagen_url: normalized.imagen_url || fallback.imagen_url,
      latitud: normalized.latitud ?? fallback.latitud,
      longitud: normalized.longitud ?? fallback.longitud,
    };
    const local = await readLocal();
    await writeLocal([request, ...local.filter((item) => item.id !== request.id)]);
    return { request, synced: true };
  } catch {
    const local = await readLocal();
    await writeLocal([fallback, ...local.filter((item) => item.id !== fallback.id)]);
    return { request: fallback, synced: false };
  }
}

/**
 * Reintenta enviar a Supabase las solicitudes guardadas en este dispositivo.
 * Si la foto quedó como URI local, la sube antes de insertar la fila.
 */
export async function syncPendingSupportRequests(): Promise<number> {
  const local = await readLocal();
  const pending = local.filter((item) => item.pending && item.id.startsWith('local-'));
  if (!pending.length) return 0;

  const pendingIds = new Set(pending.map((item) => item.id));
  const remaining = local.filter((item) => !pendingIds.has(item.id));
  let synced = 0;

  for (const request of pending) {
    let imagenUrl = request.imagen_url;
    if (imagenUrl && !/^https?:\/\//i.test(imagenUrl)) {
      const uploaded = await uploadSupportPhoto(imagenUrl, request.usuario_id);
      if (!uploaded) { remaining.push(request); continue; }
      imagenUrl = uploaded;
    }

    const payload = {
      usuario_id: request.usuario_id,
      nombre: request.nombre,
      contacto: request.contacto || null,
      categoria: request.categoria,
      rol: request.rol,
      mensaje: request.mensaje,
      imagen_url: imagenUrl || null,
      latitud: request.latitud,
      longitud: request.longitud,
      estado: 'pendiente',
      created_at: request.created_at,
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabase.from('solicitudes_ayuda').insert(payload).select('*').single();
    if (error && (/imagen_url|rol|latitud|longitud/i.test(`${error.message} ${error.details || ''}`))) {
      const { usuario_id, nombre, contacto, categoria, mensaje, estado, created_at, updated_at } = payload;
      const retry = await supabase.from('solicitudes_ayuda').insert({
        usuario_id, nombre, contacto, categoria, mensaje, estado, created_at, updated_at,
      }).select('*').single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) { remaining.push(request); continue; }
    const normalized = normalize(data as Record<string, unknown>);
    remaining.push({ ...normalized, pending: false });
    synced += 1;
  }

  await writeLocal(remaining);
  return synced;
}

/** Elimina una solicitud o reporte de incidente del panel y de este dispositivo. */
export async function deleteSupportRequest(id: string): Promise<void> {
  const local = await readLocal();
  await writeLocal(local.filter((item) => item.id !== id));
  if (id.startsWith('local-') || id.startsWith('demo-')) return;
  const { data, error } = await supabase.from('solicitudes_ayuda').delete().eq('id', id).select('id');
  if (error) {
    if (error.code === '42501') {
      throw new Error('Tu cuenta no tiene permiso para eliminar solicitudes. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en Supabase.');
    }
    throw new Error('No se pudo eliminar la solicitud. Revisa la conexión y tus permisos.');
  }
  if (!data || !data.length) {
    throw new Error('La solicitud no se eliminó: falta permiso de borrado en Supabase. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en el SQL Editor.');
  }
}

export async function updateSupportRequest(
  id: string,
  patch: { estado?: SupportStatus; respuesta?: string },
): Promise<{ synced: boolean }> {
  const local = await readLocal();
  const stored = local.find((item) => item.id === id);
  if (stored) {
    await writeLocal(local.map((item) => item.id === id ? { ...item, ...patch } : item));
  } else {
    // Las filas de demostración también se recuerdan localmente para no
    // perder el estado ni la respuesta al refrescar la bandeja.
    const demo = DEMO_SUPPORT_REQUESTS.find((item) => item.id === id);
    if (demo) await writeLocal([{ ...demo, ...patch, pending: true }, ...local]);
  }
  if (id.startsWith('local-') || id.startsWith('demo-')) return { synced: false };
  try {
    const { error } = await supabase
      .from('solicitudes_ayuda')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
    return { synced: true };
  } catch {
    return { synced: false };
  }
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

/**
 * Módulo 3 · Evidencia Fotográfica e Incidencias.
 *
 * A report is always written to an on-device queue first. The photo is copied to
 * the app's document directory (native) or inlined as a data URL (web) so the
 * evidence survives cache cleanups and page reloads while the device is offline.
 * The queue is then pushed to Supabase Storage + the `incidencias` table, and
 * retried automatically when the connection returns.
 */

export type IncidentType = 'obstruccion_vial' | 'rechazo_material' | 'falla_mecanica' | 'otro';

export const INCIDENT_BUCKET = 'evidencias-incidencias';

export const INCIDENT_TYPES: {
  id: IncidentType;
  label: string;
  hint: string;
  icon: string;
  tone: 'amber' | 'gray' | 'blue' | 'green';
}[] = [
  { id: 'obstruccion_vial', label: 'Obstrucción vial', hint: 'Vía bloqueada o de difícil acceso', icon: '⚠', tone: 'amber' },
  { id: 'rechazo_material', label: 'Rechazo de material', hint: 'Residuos mezclados / no aprovechables', icon: '⊘', tone: 'gray' },
  { id: 'falla_mecanica', label: 'Falla mecánica / Problema operativo', hint: 'Camión, equipo o jornada detenida', icon: '⚙', tone: 'blue' },
  { id: 'otro', label: 'Otro', hint: 'Describe la situación en el detalle', icon: '✎', tone: 'green' },
];

export type IncidentLocation = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export type IncidentReport = {
  id: string;
  conductor_id: string;
  conductor_nombre: string;
  tipo: IncidentType;
  descripcion: string;
  latitud: number;
  longitud: number;
  precision_gps: number | null;
  foto_url: string | null;
  /** Local copy used while the report is offline. Never sent to the database. */
  foto_local: string | null;
  created_at: string;
  /** True when the row is still queued on this device and not yet in Supabase. */
  pending?: boolean;
};

export type NewIncidentReport = Omit<IncidentReport, 'id' | 'created_at' | 'pending' | 'foto_url'> & {
  id?: string;
  foto_url?: string | null;
};

const PENDING_KEY = 'ecopillco:incidencias-pendientes';
const PENDING_LIMIT = 20;
const PHOTO_FOLDER = 'incidencias';
const GPS_TIMEOUT_MS = 15000;

export function incidentLabel(id: IncidentType): string {
  return INCIDENT_TYPES.find((type) => type.id === id)?.label || 'Otro';
}

export function incidentTone(id: IncidentType): 'amber' | 'gray' | 'blue' | 'green' {
  return INCIDENT_TYPES.find((type) => type.id === id)?.tone || 'green';
}

export function formatIncidentDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatCoordinates(latitude: number, longitude: number, accuracy?: number | null): string {
  const base = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return accuracy && Number.isFinite(accuracy) ? `${base} · ±${Math.round(accuracy)} m` : base;
}

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function normalizeType(value: unknown): IncidentType {
  return INCIDENT_TYPES.some((type) => type.id === value) ? value as IncidentType : 'otro';
}

function normalizeIncident(row: Record<string, unknown>, pending = false): IncidentReport {
  return {
    id: String(row.id || localId()),
    conductor_id: String(row.conductor_id || ''),
    conductor_nombre: String(row.conductor_nombre || 'Conductor'),
    tipo: normalizeType(row.tipo),
    descripcion: String(row.descripcion || ''),
    latitud: Number(row.latitud) || 0,
    longitud: Number(row.longitud) || 0,
    precision_gps: row.precision_gps == null || row.precision_gps === '' ? null : Number(row.precision_gps),
    foto_url: typeof row.foto_url === 'string' && row.foto_url ? row.foto_url : null,
    foto_local: typeof row.foto_local === 'string' && row.foto_local ? row.foto_local : null,
    created_at: String(row.created_at || new Date().toISOString()),
    ...(pending ? { pending: true } : {}),
  };
}

function toRow(report: IncidentReport) {
  return {
    id: report.id,
    conductor_id: report.conductor_id,
    conductor_nombre: report.conductor_nombre,
    tipo: report.tipo,
    descripcion: report.descripcion,
    latitud: report.latitud,
    longitud: report.longitud,
    precision_gps: report.precision_gps,
    foto_url: report.foto_url,
    created_at: report.created_at,
  };
}

/** Automatic GPS fix with a timeout and a last-known-position fallback. */
export async function captureCurrentLocation(): Promise<IncidentLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Permite el acceso a la ubicación para registrar el punto exacto de la incidencia.');
  }
  let position: Location.LocationObject | null = null;
  try {
    position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), GPS_TIMEOUT_MS)),
    ]);
  } catch {
    position = null;
  }
  if (!position) position = await Location.getLastKnownPositionAsync().catch(() => null);
  if (!position) {
    throw new Error('No pudimos obtener tus coordenadas. Activa el GPS, sal a un espacio abierto y vuelve a intentarlo.');
  }
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: typeof position.coords.accuracy === 'number' ? position.coords.accuracy : null,
  };
}

function photoExtension(uri: string): string {
  const clean = uri.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'png';
  if (clean.endsWith('.webp')) return 'webp';
  if (clean.endsWith('.heic')) return 'heic';
  if (clean.endsWith('.heif')) return 'heif';
  return 'jpg';
}

function mimeForExtension(extension: string): string {
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'heic') return 'image/heic';
  if (extension === 'heif') return 'image/heif';
  return 'image/jpeg';
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('No pudimos leer la imagen.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Keep a durable copy of the selected photo. Native builds copy it into the app
 * documents folder; web transforms the temporary blob URL into a data URL so it
 * stays available after a reload while the report is pending.
 */
export async function prepareIncidentPhoto(uri: string, incidentId: string): Promise<string> {
  if (Platform.OS === 'web') {
    if (uri.startsWith('data:')) return uri;
    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      if (typeof FileReader === 'undefined') return uri;
      const dataUrl = await readAsDataUrl(blob);
      return dataUrl || uri;
    } catch {
      return uri;
    }
  }
  try {
    const folder = new FileSystem.Directory(FileSystem.Paths.document, PHOTO_FOLDER);
    if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
    const extension = photoExtension(uri);
    const target = new FileSystem.File(folder, `${incidentId}.${extension}`);
    if (target.exists) target.delete();
    await new FileSystem.File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

/** Remove the local photo copy once the report is safely stored in Supabase. */
export async function deleteIncidentPhoto(uri: string | null): Promise<void> {
  if (!uri || Platform.OS === 'web' || uri.startsWith('data:') || !uri.includes(`/${PHOTO_FOLDER}/`)) return;
  try {
    const file = new FileSystem.File(uri);
    if (file.exists) file.delete();
  } catch {
    // A stale local file is harmless; the report was already synchronized.
  }
}

async function uploadIncidentPhoto(uri: string, conductorId: string, incidentId: string): Promise<string | null> {
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    const extension = photoExtension(uri) === 'jpg' && blob.type.includes('png')
      ? 'png'
      : blob.type.includes('webp') ? 'webp' : blob.type.includes('png') ? 'png' : photoExtension(uri);
    const mime = blob.type || mimeForExtension(extension);
    const path = `${conductorId}/${incidentId}.${extension}`;
    const bucket = supabase.storage.from(INCIDENT_BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: mime, upsert: true });
    if (error) return null;
    return bucket.getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

async function readPending(): Promise<IncidentReport[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeIncident(row, true))
      .slice(0, PENDING_LIMIT);
  } catch {
    return [];
  }
}

async function writePending(reports: IncidentReport[]): Promise<void> {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(reports.slice(0, PENDING_LIMIT)));
}

/** Push one queued report: photo first, then the database row (idempotent by id). */
async function pushIncident(report: IncidentReport): Promise<{ report: IncidentReport; synced: boolean }> {
  let photoUrl = report.foto_url;
  if (!photoUrl && report.foto_local) {
    photoUrl = await uploadIncidentPhoto(report.foto_local, report.conductor_id, report.id);
  }
  if (!photoUrl) return { report, synced: false };
  const next: IncidentReport = { ...report, foto_url: photoUrl };
  const { error } = await supabase
    .from('incidencias')
    .upsert(toRow(next), { onConflict: 'id', ignoreDuplicates: true });
  if (error) return { report: next, synced: false };
  return { report: { ...next, foto_local: null }, synced: true };
}

/** Remote history, scoped to the signed-in driver when an id is provided. */
export async function fetchIncidents(conductorId?: string): Promise<IncidentReport[]> {
  let query = supabase
    .from('incidencias')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (conductorId) query = query.eq('conductor_id', conductorId);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((row) => normalizeIncident(row as Record<string, unknown>));
}

/** Reports already captured on this device that Supabase has not accepted yet. */
export async function pendingIncidents(): Promise<IncidentReport[]> {
  return readPending();
}

/**
 * Always queue first so nothing is lost, then try to send immediately. When the
 * upload or insert fails the report stays marked "Pendiente de sincronización".
 */
export async function saveIncidentReport(input: NewIncidentReport): Promise<{ report: IncidentReport; synced: boolean }> {
  const report: IncidentReport = {
    ...input,
    id: input.id || localId(),
    foto_url: input.foto_url ?? null,
    created_at: new Date().toISOString(),
    pending: true,
  };
  const queued = await readPending();
  await writePending([report, ...queued.filter((item) => item.id !== report.id)]);

  const result = await pushIncident(report);
  if (!result.synced) return { report: result.report, synced: false };

  const remaining = (await readPending()).filter((item) => item.id !== report.id);
  await writePending(remaining);
  await deleteIncidentPhoto(report.foto_local);
  return { report: result.report, synced: true };
}

/** Retry every queued report. Safe to call repeatedly (idempotent by report id). */
export async function syncPendingIncidents(): Promise<{ synced: number; remaining: number }> {
  const queued = await readPending();
  if (!queued.length) return { synced: 0, remaining: 0 };
  const remaining: IncidentReport[] = [];
  let synced = 0;
  for (const report of queued) {
    const result = await pushIncident(report);
    if (result.synced) {
      synced += 1;
      await deleteIncidentPhoto(report.foto_local);
    } else {
      remaining.push(result.report);
    }
  }
  await writePending(remaining);
  return { synced, remaining: remaining.length };
}

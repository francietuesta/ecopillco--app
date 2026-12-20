import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { isRemoteImage } from '@/lib/remote-image';
import { describeLastUploadFailure, uploadImage } from '@/lib/storage-upload';
import { safeUploadName } from '@/lib/upload-guard';
import {
  CITIZEN_TUTORIALS, TUTORIAL_CATEGORIES,
  type Tutorial, type TutorialCategoryId,
} from '@/lib/tutorials';

/**
 * Tutoriales administrables desde el panel administrativo.
 *
 * La tabla `tutoriales` de Supabase es la fuente principal: el panel crea,
 * edita, publica u oculta tutoriales y la app del ciudadano muestra los activos
 * en la sección «Tutoriales». Si la migración aún no está aplicada, el panel
 * conserva los cambios en el dispositivo y la app usa el catálogo local.
 */

export type TutorialSource = 'supabase' | 'local' | 'demo';

export type ManagedTutorial = Tutorial & {
  imageUrl: string | null;
  order: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TutorialDraft = Omit<ManagedTutorial, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: string;
};

export const TUTORIAL_ICON_OPTIONS = [
  '📘', '🗑️', '🥬', '🧴', '🔋', '🛍️', '🗓️', '🐕', '🔥', '🌊', '🌳', '🤝', '📍', '📅', '♻️', '💡',
];

const CACHE_KEY = 'ecopillco:tutoriales-cms:v1';
const PENDING_KEY = 'ecopillco:tutoriales-cms-pendientes:v1';
const HIDDEN_KEY = 'ecopillco:tutoriales-cms-ocultos:v1';
const TABLE = 'tutoriales';
const IMAGE_BUCKET = 'tutoriales';
const MAX_TUTORIALS = 200;

const CATEGORY_ORDER: Record<TutorialCategoryId, number> = { casa: 0, calle: 1, comunidad: 2 };

function localId(): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeCategory(value: unknown, fallback: TutorialCategoryId = 'casa'): TutorialCategoryId {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (raw === 'casa' || raw === 'en casa') return 'casa';
  if (raw === 'calle' || raw === 'en tu calle') return 'calle';
  if (raw === 'comunidad' || raw === 'con tu comunidad') return 'comunidad';
  return fallback;
}

function normalizeLines(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function normalizeInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function normalizeTutorial(row: Record<string, unknown>): ManagedTutorial {
  const createdAt = text(row.created_at ?? row.createdAt, new Date().toISOString());
  return {
    id: text(row.id) || localId(),
    category: normalizeCategory(row.categoria ?? row.category),
    icon: text(row.icono ?? row.icon, '📘').trim() || '📘',
    title: text(row.titulo ?? row.title, 'Tutorial de EcoPillco'),
    summary: text(row.resumen ?? row.summary),
    intro: text(row.introduccion ?? row.intro),
    minutes: normalizeInteger(row.minutos ?? row.minutes, 4, 1, 120),
    steps: normalizeLines(row.pasos ?? row.steps),
    tips: normalizeLines(row.consejos ?? row.tips),
    imageUrl: text(row.imagen_url ?? row.imageUrl).trim() || null,
    order: normalizeInteger(row.orden ?? row.order, 0, 0, 9999),
    active: row.activo === undefined && row.active === undefined
      ? true
      : Boolean(row.activo ?? row.active),
    createdAt,
    updatedAt: text(row.updated_at ?? row.updatedAt, createdAt),
  };
}

function toRow(tutorial: ManagedTutorial) {
  return {
    id: tutorial.id,
    titulo: tutorial.title,
    resumen: tutorial.summary,
    introduccion: tutorial.intro,
    categoria: tutorial.category,
    icono: tutorial.icon,
    minutos: tutorial.minutes,
    pasos: tutorial.steps,
    consejos: tutorial.tips,
    imagen_url: tutorial.imageUrl && isRemoteImage(tutorial.imageUrl) ? tutorial.imageUrl : null,
    orden: tutorial.order,
    activo: tutorial.active,
    created_at: tutorial.createdAt,
    updated_at: tutorial.updatedAt,
  };
}

/** Los tutoriales activos primero y luego por orden/categoría. */
export function sortTutorials<T extends ManagedTutorial | Tutorial>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const orderA = 'order' in a ? a.order : 0;
    const orderB = 'order' in b ? b.order : 0;
    if (orderA !== orderB) return orderA - orderB;
    const categoryA = CATEGORY_ORDER[normalizeCategory(a.category)];
    const categoryB = CATEGORY_ORDER[normalizeCategory(b.category)];
    if (categoryA !== categoryB) return categoryA - categoryB;
    return a.title.localeCompare(b.title, 'es');
  });
}

export function formatTutorialLines(lines: string[]): string {
  return lines.join('\n');
}

export function parseTutorialLines(value: string): string[] {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function validateTutorialDraft(draft: TutorialDraft): string | null {
  const title = draft.title.trim();
  const summary = draft.summary.trim();
  const intro = draft.intro.trim();
  const icon = draft.icon.trim();
  if (title.length < 3) return 'Escribe un título de al menos 3 caracteres.';
  if (title.length > 160) return 'El título no puede superar los 160 caracteres.';
  if (summary.length < 5) return 'Escribe un resumen de al menos 5 caracteres.';
  if (summary.length > 300) return 'El resumen no puede superar los 300 caracteres.';
  if (intro.length > 2000) return 'La introducción no puede superar los 2000 caracteres.';
  if (icon.length > 8) return 'Usa un emoji o símbolo corto para el icono.';
  if (!Number.isInteger(draft.minutes) || draft.minutes < 1 || draft.minutes > 120) {
    return 'La duración debe ser un número entero entre 1 y 120 minutos.';
  }
  if (!TUTORIAL_CATEGORIES.some((category) => category.id === draft.category)) {
    return 'Selecciona una categoría válida.';
  }
  if (!draft.steps.length) return 'Agrega al menos un paso (uno por línea).';
  if (draft.steps.length > 30) return 'Puedes agregar como máximo 30 pasos.';
  if (draft.steps.some((step) => step.length < 2 || step.length > 500)) {
    return 'Cada paso debe tener entre 2 y 500 caracteres.';
  }
  if (draft.tips.length > 30) return 'Puedes agregar como máximo 30 consejos.';
  if (draft.tips.some((tip) => tip.length < 2 || tip.length > 500)) {
    return 'Cada consejo debe tener entre 2 y 500 caracteres.';
  }
  const image = draft.imageUrl?.trim();
  if (image && !/^(https?:\/\/|blob:|data:|file:)/i.test(image)) {
    return 'La imagen debe ser una URL http(s) o un archivo seleccionado desde tu dispositivo.';
  }
  if (!Number.isInteger(draft.order) || draft.order < 0 || draft.order > 9999) {
    return 'El orden debe ser un número entero entre 0 y 9999.';
  }
  return null;
}

export function emptyTutorialDraft(): TutorialDraft {
  return {
    category: 'casa',
    icon: '📘',
    title: '',
    summary: '',
    intro: '',
    minutes: 4,
    steps: [],
    tips: [],
    imageUrl: null,
    order: 0,
    active: true,
  };
}

export function draftFromTutorial(tutorial: ManagedTutorial): TutorialDraft {
  return {
    id: tutorial.id,
    category: tutorial.category,
    icon: tutorial.icon,
    title: tutorial.title,
    summary: tutorial.summary,
    intro: tutorial.intro,
    minutes: tutorial.minutes,
    steps: [...tutorial.steps],
    tips: [...tutorial.tips],
    imageUrl: tutorial.imageUrl && isRemoteImage(tutorial.imageUrl) ? tutorial.imageUrl : null,
    order: tutorial.order,
    active: tutorial.active,
    createdAt: tutorial.createdAt,
  };
}

/* ----------------------------- Panel (admin) ----------------------------- */

function seedManagedTutorials(): ManagedTutorial[] {
  const now = new Date().toISOString();
  return CITIZEN_TUTORIALS.map((tutorial, index) => ({
    ...tutorial,
    steps: [...tutorial.steps],
    tips: [...tutorial.tips],
    imageUrl: tutorial.imageUrl ?? null,
    order: index + 1,
    active: true,
    createdAt: now,
    updatedAt: now,
  }));
}

async function readList(key: string): Promise<ManagedTutorial[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map(normalizeTutorial)
      .slice(0, MAX_TUTORIALS);
  } catch {
    return null;
  }
}

async function writeList(key: string, list: ManagedTutorial[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list.slice(0, MAX_TUTORIALS)));
}

async function readHidden(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(HIDDEN_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

async function writeHidden(list: string[]): Promise<void> {
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(Array.from(new Set(list)).slice(-MAX_TUTORIALS)));
}

async function fetchRemoteTutorials(activeOnly: boolean): Promise<ManagedTutorial[] | null> {
  try {
    let query = supabase
      .from(TABLE)
      .select('*')
      .order('orden', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(MAX_TUTORIALS);
    if (activeOnly) query = query.eq('activo', true);
    const { data, error } = await query;
    if (error || !data) return null;
    return data.map((row) => normalizeTutorial(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

export async function loadManagedTutorials(): Promise<{ tutorials: ManagedTutorial[]; source: TutorialSource }> {
  const [remote, cache, pending, hidden] = await Promise.all([
    fetchRemoteTutorials(false),
    readList(CACHE_KEY),
    readList(PENDING_KEY),
    readHidden(),
  ]);
  const hiddenIds = new Set(hidden);
  const pendingList = (pending ?? []).filter((item) => !hiddenIds.has(item.id));

  if (remote) {
    const pendingIds = new Set(pendingList.map((item) => item.id));
    const merged = sortTutorials([
      ...remote.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
      ...pendingList,
    ]);
    await writeList(CACHE_KEY, merged).catch(() => undefined);
    return { tutorials: merged, source: pendingList.length ? 'local' : 'supabase' };
  }

  const base = cache ?? seedManagedTutorials();
  const pendingIds = new Set(pendingList.map((item) => item.id));
  const merged = sortTutorials([
    ...pendingList,
    ...base.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
  ]);
  if (!cache) await writeList(CACHE_KEY, merged).catch(() => undefined);
  return { tutorials: merged, source: cache ? 'local' : 'demo' };
}

export async function saveTutorial(input: TutorialDraft): Promise<{ tutorial: ManagedTutorial; synced: boolean }> {
  const [cache, pending] = await Promise.all([readList(CACHE_KEY), readList(PENDING_KEY)]);
  const existing = (cache ?? []).find((item) => item.id === input.id)
    ?? (pending ?? []).find((item) => item.id === input.id);
  const now = new Date().toISOString();
  const tutorial: ManagedTutorial = {
    id: input.id || localId(),
    category: input.category,
    icon: input.icon.trim() || '📘',
    title: input.title.trim(),
    summary: input.summary.trim(),
    intro: input.intro.trim(),
    minutes: input.minutes,
    steps: input.steps.map((item) => item.trim()).filter(Boolean),
    tips: input.tips.map((item) => item.trim()).filter(Boolean),
    imageUrl: input.imageUrl?.trim() || null,
    order: input.order,
    active: input.active,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  const nextCache = [tutorial, ...(cache ?? []).filter((item) => item.id !== tutorial.id)];
  await writeList(CACHE_KEY, nextCache);
  const hidden = await readHidden();
  if (hidden.includes(tutorial.id)) await writeHidden(hidden.filter((id) => id !== tutorial.id));

  const row = toRow(tutorial);
  let { error } = await supabase.from(TABLE).upsert(row, { onConflict: 'id' });
  // Instalaciones con la migración 003 pero sin la 004: reintenta sin la imagen.
  if (error && /imagen_url/i.test(`${error.message || ''} ${error.details || ''}`)) {
    const { imagen_url: _ignored, ...legacyRow } = row;
    ({ error } = await supabase.from(TABLE).upsert(legacyRow, { onConflict: 'id' }));
  }
  const nextPending = (pending ?? []).filter((item) => item.id !== tutorial.id);
  await writeList(PENDING_KEY, error ? [tutorial, ...nextPending] : nextPending);
  return { tutorial, synced: !error };
}

/**
 * Sube la imagen de un tutorial al bucket público `tutoriales`. Lanza un error
 * legible si no se puede guardar, para no almacenar rutas temporales que otros
 * dispositivos no puedan abrir.
 */
export async function uploadTutorialImage(uri: string, userId: string): Promise<string> {
  if (isRemoteImage(uri)) return uri;
  const uploaded = await uploadImage({
    uri,
    bucket: IMAGE_BUCKET,
    label: 'La imagen del tutorial',
    path: (extension) => safeUploadName(userId || 'admin', extension, 'tutorial-'),
  });
  if (uploaded) return uploaded;
  const reason = describeLastUploadFailure();
  throw new Error(reason
    ? `No se pudo subir la imagen (${reason}). Revisa tu conexión e inténtalo de nuevo.`
    : 'No se pudo subir la imagen. Usa una imagen JPG, PNG o WebP de menos de 5 MB.');
}

export async function deleteTutorial(id: string): Promise<{ synced: boolean }> {
  const [cache, pending, hidden] = await Promise.all([
    readList(CACHE_KEY),
    readList(PENDING_KEY),
    readHidden(),
  ]);
  await writeList(CACHE_KEY, (cache ?? []).filter((item) => item.id !== id));
  await writeList(PENDING_KEY, (pending ?? []).filter((item) => item.id !== id));
  await writeHidden([...hidden, id]);

  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  return { synced: !error };
}

/* --------------------------- App del ciudadano --------------------------- */

/**
 * Carga los tutoriales activos desde Supabase. Si la tabla todavía no existe
 * o falla la red, usa el catálogo local incluido en la app.
 */
export async function loadCitizenTutorials(): Promise<{ tutorials: Tutorial[]; source: TutorialSource }> {
  const remote = await fetchRemoteTutorials(true);
  if (remote === null) {
    return { tutorials: sortTutorials(CITIZEN_TUTORIALS), source: 'demo' };
  }
  const active = remote
    .filter((tutorial) => tutorial.active)
    .map((tutorial): Tutorial => ({
      id: tutorial.id,
      category: tutorial.category,
      icon: tutorial.icon,
      title: tutorial.title,
      summary: tutorial.summary,
      intro: tutorial.intro,
      minutes: tutorial.minutes,
      steps: tutorial.steps,
      tips: tutorial.tips,
      imageUrl: tutorial.imageUrl,
    }));
  return { tutorials: sortTutorials(active), source: 'supabase' };
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { isRemoteImage } from '@/lib/remote-image';
import { localImageDataUrl } from '@/lib/image-fallback';
import { extensionForMime, safeUploadName, validateImageBlob } from '@/lib/upload-guard';

/* ---------------------------------------------------------------------------
 * Novedades del distrito.
 *
 * The administrator creates, edits, publishes and hides news posts in the
 * dashboard; citizens read the published ones in `/news`. Supabase is read
 * first and a local copy keeps the module usable before the migration is
 * applied or while the device is offline.
 * ------------------------------------------------------------------------- */

export type NewsCategory = 'Noticias' | 'Campañas' | 'Avisos';
export type NewsStatus = 'publicada' | 'programada' | 'oculta';
export type NewsSource = 'supabase' | 'local' | 'demo';

export type NewsPost = {
  id: string;
  title: string;
  description: string;
  category: NewsCategory;
  imageUrl: string | null;
  /** Local calendar date in YYYY-MM-DD format; the day it becomes visible. */
  publishedAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NewsDraft = Omit<NewsPost, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: string;
};

export type NewsCategoryMeta = {
  id: NewsCategory;
  icon: string;
  tint: string;
  tone: 'green' | 'blue' | 'amber';
  detail: string;
};

/** Categories available to both the admin editor and the citizen filters. */
export const NEWS_CATEGORIES: NewsCategoryMeta[] = [
  { id: 'Noticias', icon: '📰', tint: '#E9F1FE', tone: 'blue', detail: 'Noticias e información del distrito.' },
  { id: 'Campañas', icon: '🌿', tint: '#E7F5EC', tone: 'green', detail: 'Campañas ambientales y jornadas vecinales.' },
  { id: 'Avisos', icon: '📢', tint: '#FEF0DE', tone: 'amber', detail: 'Avisos y cambios en el servicio de recolección.' },
];

export function newsCategoryMeta(category: NewsCategory): NewsCategoryMeta {
  return NEWS_CATEGORIES.find((item) => item.id === category) ?? NEWS_CATEGORIES[0];
}

/* --------------------------------- Dates --------------------------------- */

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Local calendar stamp, not UTC: a post must become visible at local midnight. */
export function newsDateStamp(date = new Date()): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDaysToNewsDate(days: number, from = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return newsDateStamp(date);
}

export function isValidNewsDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function formatNewsDate(value: string): string {
  if (!isValidNewsDate(value)) return value;
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/* --------------------------------- Status -------------------------------- */

export function newsStatus(
  post: Pick<NewsPost, 'active' | 'publishedAt'>,
  today = newsDateStamp(),
): NewsStatus {
  if (!post.active) return 'oculta';
  if (post.publishedAt > today) return 'programada';
  return 'publicada';
}

export function newsStatusMeta(status: NewsStatus): {
  label: string;
  tone: 'green' | 'blue' | 'amber';
} {
  switch (status) {
    case 'publicada': return { label: 'Publicada', tone: 'green' };
    case 'programada': return { label: 'Programada', tone: 'blue' };
    default: return { label: 'Oculta', tone: 'amber' };
  }
}

/** A citizen sees a post when it is active and its publication date arrived. */
export function isNewsLive(post: NewsPost, today = newsDateStamp()): boolean {
  return newsStatus(post, today) === 'publicada';
}

const STATUS_ORDER: Record<NewsStatus, number> = { publicada: 0, programada: 1, oculta: 2 };

/** Published first, newest publication date first, then most recently edited. */
export function sortNews(list: NewsPost[]): NewsPost[] {
  return [...list].sort((a, b) => {
    const byStatus = STATUS_ORDER[newsStatus(a)] - STATUS_ORDER[newsStatus(b)];
    if (byStatus !== 0) return byStatus;
    const byDate = b.publishedAt.localeCompare(a.publishedAt);
    if (byDate !== 0) return byDate;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

/* ------------------------------- Validation ------------------------------ */

export function validateNewsDraft(draft: NewsDraft): string | null {
  const title = draft.title.trim();
  const description = draft.description.trim();
  if (title.length < 3) return 'Escribe un título de al menos 3 caracteres.';
  if (title.length > 160) return 'El título no puede superar los 160 caracteres.';
  if (description.length < 10) return 'Escribe una descripción de al menos 10 caracteres.';
  if (description.length > 2000) return 'La descripción no puede superar los 2000 caracteres.';
  if (!NEWS_CATEGORIES.some((item) => item.id === draft.category)) return 'Selecciona una categoría válida.';
  if (!isValidNewsDate(draft.publishedAt)) return 'La fecha de publicación debe usar el formato AAAA-MM-DD.';
  const image = draft.imageUrl?.trim();
  if (image && !/^(https?:\/\/|blob:|data:|file:)/i.test(image)) {
    return 'La imagen debe ser una URL http(s) o un archivo seleccionado desde tu dispositivo.';
  }
  return null;
}

/* ------------------------------ Draft helpers ----------------------------- */

export function emptyNewsDraft(): NewsDraft {
  return {
    title: '',
    description: '',
    category: 'Noticias',
    imageUrl: null,
    publishedAt: newsDateStamp(),
    active: true,
  };
}

export function draftFromNews(post: NewsPost): NewsDraft {
  return {
    id: post.id,
    title: post.title,
    description: post.description,
    category: post.category,
    imageUrl: post.imageUrl,
    publishedAt: post.publishedAt,
    active: post.active,
    createdAt: post.createdAt,
  };
}

/* ------------------------------- Normalizers ------------------------------ */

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

function normalizeCategory(value: unknown): NewsCategory {
  const label = typeof value === 'string' ? value.trim() : '';
  const match = NEWS_CATEGORIES.find((item) => item.id.toLowerCase() === label.toLowerCase());
  return match?.id ?? 'Noticias';
}

function normalizeDate(value: unknown): string {
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
    if (match && isValidNewsDate(match[1])) return match[1];
  }
  return newsDateStamp();
}

function normalizePost(row: Record<string, unknown>): NewsPost {
  const createdAt = text(row.created_at ?? row.createdAt, new Date().toISOString());
  const image = row.imagen_url ?? row.imageUrl;
  return {
    id: text(row.id) || localId(),
    title: text(row.titulo ?? row.title, 'Novedad del distrito'),
    description: text(row.descripcion ?? row.description),
    category: normalizeCategory(row.categoria ?? row.category),
    imageUrl: typeof image === 'string' && image ? image : null,
    publishedAt: normalizeDate(row.fecha_publicacion ?? row.publishedAt ?? row.fecha),
    active: row.activa === undefined && row.active === undefined ? true : Boolean(row.activa ?? row.active),
    createdAt,
    updatedAt: text(row.updated_at ?? row.updatedAt, createdAt),
  };
}

function toRow(post: NewsPost) {
  return {
    id: post.id,
    titulo: post.title,
    descripcion: post.description,
    categoria: post.category,
    // Nunca enviamos a Supabase URLs temporales (blob:/file:): otros equipos no
    // pueden abrirlas y el anuncio quedaría con la imagen en blanco.
    imagen_url: isRemoteImage(post.imageUrl) ? post.imageUrl : null,
    fecha_publicacion: post.publishedAt,
    activa: post.active,
    created_at: post.createdAt,
    updated_at: post.updatedAt,
  };
}

/** true only for URLs any device can download (http/https). */
export { isRemoteImage } from '@/lib/remote-image';

/* ------------------------------- Persistence ------------------------------ */

const CACHE_KEY = 'ecopillco:novedades:v1';
const PENDING_KEY = 'ecopillco:novedades-pendientes:v1';
const HIDDEN_KEY = 'ecopillco:novedades-ocultas:v1';
const TABLE = 'novedades';
const BUCKET = 'novedades';
const MAX_POSTS = 200;

async function readPostList(key: string): Promise<NewsPost[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizePost(row))
      .slice(0, MAX_POSTS);
  } catch {
    return null;
  }
}

async function writePostList(key: string, list: NewsPost[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list.slice(0, MAX_POSTS)));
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
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(Array.from(new Set(list)).slice(-MAX_POSTS)));
}

/** Realistic initial posts used until Supabase returns rows. */
function seedNews(): NewsPost[] {
  const now = new Date().toISOString();
  return [
    {
      id: '55555555-5555-4555-8555-555555555501',
      title: 'Nueva planta de valorización de residuos orgánicos',
      description: 'El municipio inaugura una planta procesadora de compost para transformar residuos domiciliarios en abono para los parques.',
      category: 'Noticias',
      imageUrl: null,
      publishedAt: addDaysToNewsDate(-3),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555502',
      title: '¡Juntos mantenemos Pillcomarca limpio y verde!',
      description: 'Participa en la jornada vecinal de recolección de botellas plásticas y cartón. Una pequeña acción hace una gran diferencia.',
      category: 'Campañas',
      imageUrl: null,
      publishedAt: addDaysToNewsDate(-6),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555503',
      title: 'Horario especial por feriado patronal',
      description: 'El servicio de recolección nocturna se adelantará a las 18:00 horas durante los días festivos.',
      category: 'Avisos',
      imageUrl: null,
      publishedAt: addDaysToNewsDate(-8),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555504',
      title: 'Aprende a separar tus residuos en casa',
      description: 'Talleres gratuitos para juntas vecinales sobre residuos orgánicos, reciclables y no aprovechables.',
      category: 'Noticias',
      imageUrl: null,
      publishedAt: addDaysToNewsDate(-13),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function fetchRemoteNews(): Promise<NewsPost[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('fecha_publicacion', { ascending: false })
      .limit(MAX_POSTS);
    if (error || !data) return null;
    return data.map((row) => normalizePost(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

/**
 * Supabase is authoritative, with local pending edits over it. When the table
 * does not exist (or the device is offline) the local copy and demo seeds keep
 * the module fully usable.
 */
export async function loadNews(): Promise<{ posts: NewsPost[]; source: NewsSource }> {
  const [remote, cache, pending, hidden] = await Promise.all([
    fetchRemoteNews(),
    readPostList(CACHE_KEY),
    readPostList(PENDING_KEY),
    readHidden(),
  ]);
  const hiddenIds = new Set(hidden);
  const pendingList = (pending ?? []).filter((item) => !hiddenIds.has(item.id));

  if (remote) {
    const pendingIds = new Set(pendingList.map((item) => item.id));
    // When the table exists, Supabase is authoritative: the demo seeds live in
    // the table too (the migration inserts them), so deleting one removes it for
    // every citizen instead of bringing it back from the local copy.
    const merged = sortNews([
      ...remote.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
      ...pendingList,
    ]);
    await writePostList(CACHE_KEY, merged).catch(() => undefined);
    return { posts: merged, source: pendingList.length ? 'local' : 'supabase' };
  }

  const base = cache ?? seedNews();
  const pendingIds = new Set(pendingList.map((item) => item.id));
  const merged = sortNews([
    ...pendingList,
    ...base.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
  ]);
  if (!cache) await writePostList(CACHE_KEY, merged).catch(() => undefined);
  return { posts: merged, source: cache ? 'local' : 'demo' };
}

export async function saveNews(input: NewsDraft): Promise<{ post: NewsPost; synced: boolean }> {
  const [cache, pending] = await Promise.all([readPostList(CACHE_KEY), readPostList(PENDING_KEY)]);
  const existing = (cache ?? []).find((item) => item.id === input.id)
    ?? (pending ?? []).find((item) => item.id === input.id);
  const now = new Date().toISOString();
  const post: NewsPost = {
    id: input.id || localId(),
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    imageUrl: input.imageUrl?.trim() || null,
    publishedAt: input.publishedAt,
    active: input.active,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  const nextCache = [post, ...(cache ?? []).filter((item) => item.id !== post.id)];
  await writePostList(CACHE_KEY, nextCache);
  const hidden = await readHidden();
  if (hidden.includes(post.id)) await writeHidden(hidden.filter((id) => id !== post.id));

  const { error } = await supabase
    .from(TABLE)
    .upsert(toRow(post), { onConflict: 'id' });

  const nextPending = (pending ?? []).filter((item) => item.id !== post.id);
  await writePostList(PENDING_KEY, error ? [post, ...nextPending] : nextPending);
  return { post, synced: !error };
}

export async function deleteNews(id: string): Promise<{ synced: boolean }> {
  const [cache, pending, hidden] = await Promise.all([
    readPostList(CACHE_KEY),
    readPostList(PENDING_KEY),
    readHidden(),
  ]);
  await writePostList(CACHE_KEY, (cache ?? []).filter((item) => item.id !== id));
  await writePostList(PENDING_KEY, (pending ?? []).filter((item) => item.id !== id));
  await writeHidden([...hidden, id]);

  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  return { synced: !error };
}

/**
 * Upload the cover image to the public `novedades` bucket. Throws with a
 * user-facing message when the upload cannot be completed, so the editor never
 * stores a temporary `blob:`/`file:` URL that other devices cannot open.
 */
export async function uploadNewsImage(uri: string, userId: string): Promise<string> {
  if (isRemoteImage(uri)) return uri;
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    const mime = await validateImageBlob(blob, 'La portada');
    const path = safeUploadName(userId || 'admin', extensionForMime(mime));
    const bucket = supabase.storage.from(BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: mime, upsert: false });
    if (!error) return bucket.getPublicUrl(path).data.publicUrl;
  } catch {
    // Se intenta el respaldo embebido antes de fallar.
  }
  const fallback = await localImageDataUrl(uri);
  if (fallback) return fallback;
  throw new Error('No pudimos guardar la imagen en Supabase ni incrustarla en la novedad.');
}

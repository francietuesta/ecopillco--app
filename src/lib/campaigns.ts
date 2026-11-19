import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

/* ---------------------------------------------------------------------------
 * Módulo 4 · Publicidad y Comunicación (Pop-ups).
 *
 * The administrator creates campaigns in `campanas_popup`; citizens receive a
 * single active campaign when they open the app. Supabase is read first and the
 * local copy is always available, so the demo keeps working before the module
 * migration is applied or when the admin session has no Supabase JWT.
 * ------------------------------------------------------------------------- */

export type CampaignType = 'institucional' | 'educativo' | 'comercial';
export type CampaignFrequency = 'diaria' | 'sesion';
export type CampaignStatus = 'activa' | 'programada' | 'vencida' | 'desactivada';

export type Campaign = {
  id: string;
  title: string;
  content: string;
  type: CampaignType;
  imageUrl: string | null;
  frequency: CampaignFrequency;
  /** Local calendar date in YYYY-MM-DD format. */
  startDate: string;
  /** Local calendar date in YYYY-MM-DD format; inclusive. */
  endDate: string;
  ctaLabel: string;
  ctaUrl: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CampaignDraft = Omit<Campaign, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: string;
};

/** Palette requested for the module. The rest of EcoPillco keeps its tokens. */
export const CAMPAIGN_UI = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  primary: '#10B981',
  primaryDark: '#059669',
  ink: '#111827',
  muted: '#6B7280',
  border: '#E5E7EB',
  tint: '#ECFDF5',
  blue: '#2563EB',
  blueTint: '#EFF6FF',
  amber: '#B45309',
  amberTint: '#FEF3C7',
  danger: '#DC2626',
  dangerTint: '#FEF2F2',
} as const;

export const CAMPAIGN_TYPES: {
  id: CampaignType;
  label: string;
  icon: string;
  detail: string;
}[] = [
  { id: 'institucional', label: 'Institucional', icon: '🏛️', detail: 'Avisos oficiales de la Municipalidad de Pillcomarca.' },
  { id: 'educativo', label: 'Educativo', icon: '📚', detail: 'Buenas prácticas ambientales, reciclaje y cuidado del agua.' },
  { id: 'comercial', label: 'Comercial', icon: '🛍️', detail: 'Promociones de comercios aliados y beneficios vecinales.' },
];

export const CAMPAIGN_FREQUENCIES: {
  id: CampaignFrequency;
  label: string;
  hint: string;
}[] = [
  { id: 'diaria', label: 'Una vez al día', hint: 'Se muestra una vez cada día calendario.' },
  { id: 'sesion', label: 'En cada inicio de sesión', hint: 'Se muestra cada vez que la persona abre la app.' },
];

const TYPE_META: Record<CampaignType, { label: string; icon: string; tone: 'green' | 'blue' | 'amber'; tint: string; color: string }> = {
  institucional: { label: 'Institucional', icon: '🏛️', tone: 'green', tint: CAMPAIGN_UI.tint, color: CAMPAIGN_UI.primaryDark },
  educativo: { label: 'Educativo', icon: '📚', tone: 'blue', tint: CAMPAIGN_UI.blueTint, color: CAMPAIGN_UI.blue },
  comercial: { label: 'Comercial', icon: '🛍️', tone: 'amber', tint: CAMPAIGN_UI.amberTint, color: CAMPAIGN_UI.amber },
};

export function campaignTypeMeta(type: CampaignType) {
  return TYPE_META[type] ?? TYPE_META.institucional;
}

export function campaignTypeLabel(type: CampaignType): string {
  return campaignTypeMeta(type).label;
}

export function frequencyLabel(frequency: CampaignFrequency): string {
  return CAMPAIGN_FREQUENCIES.find((item) => item.id === frequency)?.label ?? 'Una vez al día';
}

/* --------------------------------- Dates --------------------------------- */

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Local calendar stamp, not UTC: a campaign must change day at local midnight. */
export function campaignDateStamp(date = new Date()): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDaysToStamp(days: number, from = new Date()): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return campaignDateStamp(date);
}

export function isValidCampaignDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function formatCampaignDate(value: string): string {
  if (!isValidCampaignDate(value)) return value;
  const [year, month, day] = value.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function campaignDateRange(campaign: Pick<Campaign, 'startDate' | 'endDate'>): string {
  return `${formatCampaignDate(campaign.startDate)} – ${formatCampaignDate(campaign.endDate)}`;
}

export function campaignStatus(campaign: Pick<Campaign, 'active' | 'startDate' | 'endDate'>, today = campaignDateStamp()): CampaignStatus {
  if (!campaign.active) return 'desactivada';
  if (today < campaign.startDate) return 'programada';
  if (today > campaign.endDate) return 'vencida';
  return 'activa';
}

export function campaignStatusMeta(status: CampaignStatus): {
  label: string;
  tone: 'green' | 'blue' | 'amber' | 'gray' | 'red';
} {
  switch (status) {
    case 'activa': return { label: 'Activa', tone: 'green' };
    case 'programada': return { label: 'Programada', tone: 'blue' };
    case 'vencida': return { label: 'Vencida', tone: 'gray' };
    default: return { label: 'Desactivada', tone: 'amber' };
  }
}

export function isCampaignLive(campaign: Campaign, today = campaignDateStamp()): boolean {
  return campaignStatus(campaign, today) === 'activa';
}

/* ------------------------------- Validation ------------------------------- */

export function validateCampaignDraft(draft: CampaignDraft): string | null {
  const title = draft.title.trim();
  const content = draft.content.trim();
  if (title.length < 3) return 'Escribe un título de al menos 3 caracteres.';
  if (title.length > 160) return 'El título no puede superar los 160 caracteres.';
  if (content.length < 5) return 'Escribe un contenido breve de al menos 5 caracteres.';
  if (content.length > 1200) return 'El contenido no puede superar los 1200 caracteres.';
  if (!CAMPAIGN_TYPES.some((item) => item.id === draft.type)) return 'Selecciona un tipo de campaña válido.';
  if (!CAMPAIGN_FREQUENCIES.some((item) => item.id === draft.frequency)) return 'Selecciona una frecuencia de visualización válida.';
  if (!isValidCampaignDate(draft.startDate)) return 'La fecha de inicio debe usar el formato AAAA-MM-DD.';
  if (!isValidCampaignDate(draft.endDate)) return 'La fecha de fin debe usar el formato AAAA-MM-DD.';
  if (draft.endDate < draft.startDate) return 'La fecha de fin debe ser igual o posterior a la fecha de inicio.';
  if (draft.ctaLabel.trim().length > 60) return 'El texto del botón no puede superar los 60 caracteres.';
  const link = draft.ctaUrl.trim();
  if (link.length > 500) return 'El enlace del botón no puede superar los 500 caracteres.';
  if (link && !/^https?:\/\/\S+$/i.test(link) && !link.startsWith('/')) {
    return 'El enlace del botón debe empezar con https://, http:// o una ruta interna como /schedule.';
  }
  const image = draft.imageUrl?.trim();
  if (image && !/^(https?:\/\/|blob:|data:|file:)/i.test(image)) {
    return 'La imagen debe ser una URL http(s) o un archivo seleccionado desde tu dispositivo.';
  }
  return null;
}

/* ------------------------------ Draft helpers ----------------------------- */

export function emptyCampaignDraft(): CampaignDraft {
  return {
    title: '',
    content: '',
    type: 'institucional',
    imageUrl: null,
    frequency: 'diaria',
    startDate: campaignDateStamp(),
    endDate: addDaysToStamp(30),
    ctaLabel: '',
    ctaUrl: '',
    active: true,
  };
}

export function draftFromCampaign(campaign: Campaign): CampaignDraft {
  return {
    id: campaign.id,
    title: campaign.title,
    content: campaign.content,
    type: campaign.type,
    imageUrl: campaign.imageUrl,
    frequency: campaign.frequency,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    ctaLabel: campaign.ctaLabel,
    ctaUrl: campaign.ctaUrl,
    active: campaign.active,
    createdAt: campaign.createdAt,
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

function normalizeType(value: unknown): CampaignType {
  return CAMPAIGN_TYPES.some((item) => item.id === value) ? value as CampaignType : 'institucional';
}

function normalizeFrequency(value: unknown): CampaignFrequency {
  return value === 'sesion' || value === 'session' || value === 'cada_sesion' ? 'sesion' : 'diaria';
}

function normalizeDate(value: unknown): string {
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value);
    if (match && isValidCampaignDate(match[1])) return match[1];
  }
  return campaignDateStamp();
}

function normalizeCampaign(row: Record<string, unknown>): Campaign {
  const createdAt = text(row.created_at ?? row.createdAt, new Date().toISOString());
  return {
    id: text(row.id) || localId(),
    title: text(row.titulo ?? row.title, 'Campaña municipal'),
    content: text(row.contenido ?? row.content),
    type: normalizeType(row.tipo ?? row.type),
    imageUrl: typeof (row.imagen_url ?? row.imageUrl) === 'string' && (row.imagen_url ?? row.imageUrl)
      ? String(row.imagen_url ?? row.imageUrl)
      : null,
    frequency: normalizeFrequency(row.frecuencia ?? row.frequency),
    startDate: normalizeDate(row.fecha_inicio ?? row.startDate),
    endDate: normalizeDate(row.fecha_fin ?? row.endDate),
    ctaLabel: text(row.boton_texto ?? row.ctaLabel),
    ctaUrl: text(row.boton_enlace ?? row.ctaUrl),
    active: row.activa === undefined && row.active === undefined ? true : Boolean(row.activa ?? row.active),
    createdAt,
    updatedAt: text(row.updated_at ?? row.updatedAt, createdAt),
  };
}

function toRow(campaign: Campaign) {
  return {
    id: campaign.id,
    titulo: campaign.title,
    contenido: campaign.content,
    tipo: campaign.type,
    imagen_url: campaign.imageUrl,
    frecuencia: campaign.frequency,
    fecha_inicio: campaign.startDate,
    fecha_fin: campaign.endDate,
    boton_texto: campaign.ctaLabel,
    boton_enlace: campaign.ctaUrl,
    activa: campaign.active,
    created_at: campaign.createdAt,
    updated_at: campaign.updatedAt,
  };
}

/* --------------------------------- Sorting -------------------------------- */

const STATUS_ORDER: Record<CampaignStatus, number> = { activa: 0, programada: 1, vencida: 2, desactivada: 3 };

export function sortCampaigns(list: Campaign[]): Campaign[] {
  return [...list].sort((a, b) => {
    const byStatus = STATUS_ORDER[campaignStatus(a)] - STATUS_ORDER[campaignStatus(b)];
    if (byStatus !== 0) return byStatus;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

/* ------------------------------- Persistence ------------------------------ */

const CACHE_KEY = 'ecopillco:campanas:v1';
const PENDING_KEY = 'ecopillco:campanas-pendientes:v1';
const HIDDEN_KEY = 'ecopillco:campanas-ocultas:v1';
const SEEN_PREFIX = 'ecopillco:campanas-vistas:';
const TABLE = 'campanas_popup';
const BUCKET = 'campanas';

async function readCampaignList(key: string): Promise<Campaign[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeCampaign(row))
      .slice(0, 100);
  } catch {
    return null;
  }
}

async function writeCampaignList(key: string, list: Campaign[]): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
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
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(Array.from(new Set(list)).slice(-200)));
}

/** Realistic demo campaigns used until Supabase returns rows. */
function seedCampaigns(): Campaign[] {
  const now = new Date().toISOString();
  return [
    {
      id: '44444444-4444-4444-8444-444444444401',
      title: 'Bienvenido a EcoPillco',
      content: 'Tu municipalidad ahora te acompaña con horarios, reportes y campañas ambientales en un solo lugar. Revisa el cronograma de tu zona y suma tu granito de arena.',
      type: 'institucional',
      imageUrl: null,
      frequency: 'diaria',
      startDate: addDaysToStamp(-7),
      endDate: addDaysToStamp(30),
      ctaLabel: 'Ver cronograma',
      ctaUrl: '/schedule',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      title: 'Taller de compostaje vecinal',
      content: 'Aprende a transformar tus residuos orgánicos en abono para tu huerto. Inscripciones abiertas en la oficina de medio ambiente de Pillcomarca.',
      type: 'educativo',
      imageUrl: null,
      frequency: 'sesion',
      startDate: addDaysToStamp(5),
      endDate: addDaysToStamp(25),
      ctaLabel: '',
      ctaUrl: '',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '44444444-4444-4444-8444-444444444403',
      title: 'Feria verde de mayo',
      content: 'Gracias por participar en la feria ambiental distrital. Muy pronto compartiremos las fotos y los resultados de la jornada.',
      type: 'comercial',
      imageUrl: null,
      frequency: 'diaria',
      startDate: addDaysToStamp(-30),
      endDate: addDaysToStamp(-2),
      ctaLabel: '',
      ctaUrl: '',
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function fetchRemoteCampaigns(): Promise<Campaign[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error || !data) return null;
    return data.map((row) => normalizeCampaign(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

export type CampaignSource = 'supabase' | 'local' | 'demo';

/**
 * Supabase is authoritative, with local pending edits over it. When the table
 * does not exist (or the device is offline) the local copy and demo seeds keep
 * the module fully usable.
 */
export async function loadCampaigns(): Promise<{ campaigns: Campaign[]; source: CampaignSource }> {
  const [remote, cache, pending, hidden] = await Promise.all([
    fetchRemoteCampaigns(),
    readCampaignList(CACHE_KEY),
    readCampaignList(PENDING_KEY),
    readHidden(),
  ]);
  const hiddenIds = new Set(hidden);
  const pendingList = (pending ?? []).filter((item) => !hiddenIds.has(item.id));

  if (remote) {
    const pendingIds = new Set(pendingList.map((item) => item.id));
    const merged = sortCampaigns([
      ...remote.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
      ...pendingList,
    ]);
    await writeCampaignList(CACHE_KEY, merged).catch(() => undefined);
    return { campaigns: merged, source: pendingList.length ? 'local' : 'supabase' };
  }

  const base = cache ?? seedCampaigns();
  const pendingIds = new Set(pendingList.map((item) => item.id));
  const merged = sortCampaigns([
    ...pendingList,
    ...base.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
  ]);
  if (!cache) await writeCampaignList(CACHE_KEY, merged).catch(() => undefined);
  return { campaigns: merged, source: cache ? 'local' : 'demo' };
}

export async function saveCampaign(input: CampaignDraft): Promise<{ campaign: Campaign; synced: boolean }> {
  const [cache, pending] = await Promise.all([readCampaignList(CACHE_KEY), readCampaignList(PENDING_KEY)]);
  const existing = (cache ?? []).find((item) => item.id === input.id)
    ?? (pending ?? []).find((item) => item.id === input.id);
  const now = new Date().toISOString();
  const campaign: Campaign = {
    id: input.id || localId(),
    title: input.title.trim(),
    content: input.content.trim(),
    type: input.type,
    imageUrl: input.imageUrl?.trim() || null,
    frequency: input.frequency,
    startDate: input.startDate,
    endDate: input.endDate,
    ctaLabel: input.ctaLabel.trim(),
    ctaUrl: input.ctaUrl.trim(),
    active: input.active,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  const nextCache = [campaign, ...(cache ?? []).filter((item) => item.id !== campaign.id)];
  await writeCampaignList(CACHE_KEY, nextCache);
  const hidden = await readHidden();
  if (hidden.includes(campaign.id)) await writeHidden(hidden.filter((id) => id !== campaign.id));

  const { error } = await supabase
    .from(TABLE)
    .upsert(toRow(campaign), { onConflict: 'id' });

  const nextPending = (pending ?? []).filter((item) => item.id !== campaign.id);
  await writeCampaignList(PENDING_KEY, error ? [campaign, ...nextPending] : nextPending);
  return { campaign, synced: !error };
}

export async function deleteCampaign(id: string): Promise<{ synced: boolean }> {
  const [cache, pending, hidden] = await Promise.all([
    readCampaignList(CACHE_KEY),
    readCampaignList(PENDING_KEY),
    readHidden(),
  ]);
  await writeCampaignList(CACHE_KEY, (cache ?? []).filter((item) => item.id !== id));
  await writeCampaignList(PENDING_KEY, (pending ?? []).filter((item) => item.id !== id));
  await writeHidden([...hidden, id]);

  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  return { synced: !error };
}

/**
 * Upload the banner to the public `campanas` bucket. When the bucket or the
 * admin policies are not deployed, the local URI is kept so the preview and the
 * campaign still work on this device.
 */
export async function uploadCampaignBanner(uri: string, userId: string): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    const mime = blob.type || 'image/jpeg';
    const extension = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : mime.includes('gif') ? 'gif' : 'jpg';
    const folder = userId || 'admin';
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    const bucket = supabase.storage.from(BUCKET);
    const { error } = await bucket.upload(path, blob, { contentType: mime, upsert: false });
    if (error) return null;
    return bucket.getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}

/* -------------------------- Citizen frequency gate ------------------------ */

let sessionCampaigns = new Set<string>();
let sessionOwner: string | null = null;

function beginCampaignSession(userId: string) {
  if (sessionOwner === userId) return;
  sessionOwner = userId;
  sessionCampaigns = new Set();
}

async function readSeen(userId: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(`${SEEN_PREFIX}${userId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed as Record<string, unknown>)
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string');
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

/** First campaign that the citizen should see, respecting date range and frequency. */
export async function pickCampaignForUser(userId: string, campaigns: Campaign[]): Promise<Campaign | null> {
  beginCampaignSession(userId);
  const today = campaignDateStamp();
  const seen = await readSeen(userId);
  const live = sortCampaigns(campaigns.filter((campaign) => isCampaignLive(campaign, today)));

  for (const campaign of live) {
    if (campaign.frequency === 'sesion') {
      if (!sessionCampaigns.has(campaign.id)) return campaign;
    } else if (seen[campaign.id] !== today) {
      return campaign;
    }
  }
  return null;
}

/** Marks the campaign at display time, so closing the app does not repeat it. */
export async function markCampaignShown(userId: string, campaign: Campaign): Promise<void> {
  beginCampaignSession(userId);
  if (campaign.frequency === 'sesion') {
    sessionCampaigns.add(campaign.id);
    return;
  }
  const seen = await readSeen(userId);
  seen[campaign.id] = campaignDateStamp();
  const cutoff = addDaysToStamp(-62);
  for (const [id, date] of Object.entries(seen)) {
    if (!date || date < cutoff) delete seen[id];
  }
  await AsyncStorage.setItem(`${SEEN_PREFIX}${userId}`, JSON.stringify(seen));
}

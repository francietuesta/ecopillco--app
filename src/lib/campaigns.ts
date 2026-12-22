import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { localImageDataUrl } from '@/lib/image-fallback';
import { isRemoteImage } from '@/lib/remote-image';
import { uploadImage, uploadPdf } from '@/lib/storage-upload';
import { safeUploadName } from '@/lib/upload-guard';

/* ---------------------------------------------------------------------------
 * Módulo 4 · Publicidad y Comunicación (Pop-ups).
 *
 * The administrator creates campaigns in `campanas_popup`; citizens receive
 * every active campaign when they open the app, one pop-up after another.
 * Supabase is read first and the local copy is always available, so the demo
 * keeps working before the module migration is applied or when the admin
 * session has no Supabase JWT.
 * ------------------------------------------------------------------------- */

export type CampaignType = 'institucional' | 'educativo' | 'comercial';
/** Quién recibe el pop-up: vecinos, conductores o ambos. */
export type CampaignAudience = 'todos' | 'ciudadano' | 'conductor';
/**
 * How often a citizen sees the popup:
 * - `apertura`: every time the app starts (the recommended default).
 * - `diaria`: once per local calendar day.
 * - `intervalo`: every N minutes, configured by the administrator.
 * - `semanal`: once every 7 days.
 * - `unica`: one single time per citizen, ever.
 *
 * `sesion` is kept as a legacy alias and normalizes to `apertura`.
 */
export type CampaignFrequency = 'apertura' | 'diaria' | 'intervalo' | 'semanal' | 'unica';
export type CampaignStatus = 'activa' | 'programada' | 'vencida' | 'desactivada';

export type Campaign = {
  id: string;
  title: string;
  content: string;
  type: CampaignType;
  /** Público objetivo del pop-up. */
  audience: CampaignAudience;
  imageUrl: string | null;
  /** URL pública del PDF adjunto, si el pop-up incluye documento. */
  pdfUrl: string | null;
  /** Nombre original del PDF, usado para mostrarlo y para la descarga. */
  pdfName: string;
  frequency: CampaignFrequency;
  /** Minutes between displays when `frequency === 'intervalo'`. */
  intervalMinutes: number;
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
  background: '#F4F7FC',
  surface: '#FFFFFF',
  primary: '#0F62D6',
  primaryDark: '#0B4CA8',
  ink: '#0F2137',
  muted: '#64748B',
  border: '#E6EBF3',
  tint: '#E8F1FE',
  blue: '#0F62D6',
  blueTint: '#E8F1FE',
  amber: '#B45309',
  amberTint: '#FEF0DE',
  danger: '#DC2626',
  dangerTint: '#FEF2F2',
} as const;

export const CAMPAIGN_TYPES: {
  id: CampaignType;
  label: string;
  icon: string;
  detail: string;
}[] = [
  { id: 'institucional', label: 'Institucional', icon: '🏛️', detail: 'Avisos y campañas del distrito.' },
  { id: 'educativo', label: 'Educativo', icon: '📚', detail: 'Buenas prácticas ambientales, segregación y cuidado del agua.' },
  { id: 'comercial', label: 'Comercial', icon: '🛍️', detail: 'Promociones de comercios aliados y beneficios vecinales.' },
];

export const CAMPAIGN_AUDIENCES: {
  id: CampaignAudience;
  label: string;
  short: string;
  hint: string;
}[] = [
  {
    id: 'todos', label: 'Ciudadanos y conductores', short: 'Todos',
    hint: 'El pop-up se muestra en la app de los vecinos y en la de los conductores.',
  },
  {
    id: 'ciudadano', label: 'Solo ciudadanos', short: 'Ciudadanos',
    hint: 'Solo los vecinos ven esta campaña al abrir su app.',
  },
  {
    id: 'conductor', label: 'Solo conductores', short: 'Conductores',
    hint: 'Solo el personal operativo y las cuadrillas ven esta campaña en su jornada.',
  },
];

export function campaignAudienceMeta(audience: CampaignAudience) {
  return CAMPAIGN_AUDIENCES.find((item) => item.id === audience) ?? CAMPAIGN_AUDIENCES[0];
}

export const CAMPAIGN_FREQUENCIES: {
  id: CampaignFrequency;
  label: string;
  hint: string;
}[] = [
  {
    id: 'apertura',
    label: 'Cada vez que abre la app',
    hint: 'Se muestra cada vez que el ciudadano inicia o vuelve a la app. Es la opción recomendada para avisos importantes.',
  },
  {
    id: 'diaria',
    label: 'Una vez al día',
    hint: 'Se muestra una sola vez cada día calendario, sin importar cuántas veces abra la app.',
  },
  {
    id: 'intervalo',
    label: 'Cada cierto tiempo',
    hint: 'Se muestra cada X minutos mientras la campaña esté vigente. Elige el intervalo debajo.',
  },
  {
    id: 'semanal',
    label: 'Una vez por semana',
    hint: 'Se muestra una vez cada 7 días por ciudadano.',
  },
  {
    id: 'unica',
    label: 'Solo una vez',
    hint: 'Se muestra una única vez a cada ciudadano y después no vuelve a aparecer.',
  },
];

/** Allowed range for the "every N minutes" frequency. */
export const CAMPAIGN_INTERVAL_MIN = 1;
export const CAMPAIGN_INTERVAL_MAX = 10080; // 7 days
export const CAMPAIGN_INTERVAL_DEFAULT = 60;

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

export function frequencyLabel(frequency: CampaignFrequency, intervalMinutes = CAMPAIGN_INTERVAL_DEFAULT): string {
  if (frequency === 'intervalo') return `Cada ${formatInterval(intervalMinutes)}`;
  return CAMPAIGN_FREQUENCIES.find((item) => item.id === frequency)?.label ?? 'Cada vez que abre la app';
}

/** Human readable interval: "30 min", "2 h", "1 día". */
export function formatInterval(minutes: number): string {
  const value = clampIntervalMinutes(minutes);
  if (value >= 1440 && value % 1440 === 0) {
    const days = value / 1440;
    return days === 1 ? '1 día' : `${days} días`;
  }
  if (value >= 60 && value % 60 === 0) {
    const hours = value / 60;
    return hours === 1 ? '1 hora' : `${hours} horas`;
  }
  return `${value} min`;
}

export function clampIntervalMinutes(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(numeric)) return CAMPAIGN_INTERVAL_DEFAULT;
  return Math.min(CAMPAIGN_INTERVAL_MAX, Math.max(CAMPAIGN_INTERVAL_MIN, Math.round(numeric)));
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
  if (!CAMPAIGN_AUDIENCES.some((item) => item.id === draft.audience)) return 'Selecciona a quién está dirigida la campaña: ciudadanos, conductores o ambos.';
  if (!CAMPAIGN_FREQUENCIES.some((item) => item.id === draft.frequency)) return 'Selecciona una frecuencia de visualización válida.';
  if (draft.frequency === 'intervalo') {
    const minutes = Number(draft.intervalMinutes);
    if (!Number.isInteger(minutes) || minutes < CAMPAIGN_INTERVAL_MIN || minutes > CAMPAIGN_INTERVAL_MAX) {
      return `Indica cada cuántos minutos debe mostrarse la campaña (entre ${CAMPAIGN_INTERVAL_MIN} y ${CAMPAIGN_INTERVAL_MAX}).`;
    }
  }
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
  const pdf = draft.pdfUrl?.trim();
  if (draft.pdfName.trim().length > 160) return 'El nombre del PDF no puede superar los 160 caracteres.';
  if (pdf && !/^(https?:\/\/|blob:|file:|content:)/i.test(pdf)) {
    return 'El PDF debe ser un archivo seleccionado desde tu dispositivo o una URL http(s).';
  }
  return null;
}

/* ------------------------------ Draft helpers ----------------------------- */

export function emptyCampaignDraft(): CampaignDraft {
  return {
    title: '',
    content: '',
    type: 'institucional',
    audience: 'todos',
    imageUrl: null,
    pdfUrl: null,
    pdfName: '',
    frequency: 'apertura',
    intervalMinutes: CAMPAIGN_INTERVAL_DEFAULT,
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
    audience: campaign.audience,
    imageUrl: campaign.imageUrl && isRemoteImage(campaign.imageUrl) ? campaign.imageUrl : null,
    pdfUrl: campaign.pdfUrl && /^https?:\/\//i.test(campaign.pdfUrl) ? campaign.pdfUrl : null,
    pdfName: campaign.pdfName,
    frequency: campaign.frequency,
    intervalMinutes: campaign.intervalMinutes,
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

function normalizeAudience(value: unknown): CampaignAudience {
  if (value === 'ciudadano' || value === 'conductor') return value;
  return 'todos';
}

const FREQUENCY_ALIASES: Record<string, CampaignFrequency> = {
  apertura: 'apertura', sesion: 'apertura', session: 'apertura', cada_sesion: 'apertura',
  app: 'apertura', inicio: 'apertura', siempre: 'apertura',
  diaria: 'diaria', dia: 'diaria', daily: 'diaria',
  intervalo: 'intervalo', interval: 'intervalo', minutos: 'intervalo', cada_minutos: 'intervalo',
  semanal: 'semanal', weekly: 'semanal', semana: 'semanal',
  unica: 'unica', una_vez: 'unica', vez: 'unica', once: 'unica',
};

function normalizeFrequency(value: unknown): CampaignFrequency {
  if (typeof value !== 'string') return 'apertura';
  return FREQUENCY_ALIASES[value.trim().toLowerCase()] ?? 'apertura';
}

function normalizeInterval(value: unknown): number {
  if (value === null || value === undefined || value === '') return CAMPAIGN_INTERVAL_DEFAULT;
  return clampIntervalMinutes(value);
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
  const image = row.imagen_url ?? row.imageUrl;
  const pdf = row.pdf_url ?? row.pdfUrl;
  return {
    id: text(row.id) || localId(),
    title: text(row.titulo ?? row.title, 'Campaña del distrito'),
    content: text(row.contenido ?? row.content),
    type: normalizeType(row.tipo ?? row.type),
    audience: normalizeAudience(row.audiencia ?? row.audience),
    imageUrl: typeof image === 'string' && isRemoteImage(image) ? image : null,
    pdfUrl: typeof pdf === 'string' && /^https?:\/\//i.test(pdf) ? pdf : null,
    pdfName: text(row.pdf_nombre ?? row.pdfName),
    frequency: normalizeFrequency(row.frecuencia ?? row.frequency),
    intervalMinutes: normalizeInterval(row.intervalo_minutos ?? row.intervalMinutes ?? row.frequency_minutes),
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
    audiencia: campaign.audience,
    imagen_url: isRemoteImage(campaign.imageUrl) ? campaign.imageUrl : null,
    pdf_url: campaign.pdfUrl && /^https?:\/\//i.test(campaign.pdfUrl) ? campaign.pdfUrl : null,
    pdf_nombre: campaign.pdfName,
    frecuencia: campaign.frequency,
    intervalo_minutos: campaign.intervalMinutes,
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

function campaignTimestamp(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortCampaigns(list: Campaign[]): Campaign[] {
  return [...list].sort((a, b) => {
    const byStatus = STATUS_ORDER[campaignStatus(a)] - STATUS_ORDER[campaignStatus(b)];
    if (byStatus !== 0) return byStatus;
    // Los avisos creados más recientemente se presentan primero.
    const byCreated = campaignTimestamp(b.createdAt) - campaignTimestamp(a.createdAt);
    if (byCreated !== 0) return byCreated;
    const byUpdated = campaignTimestamp(b.updatedAt) - campaignTimestamp(a.updatedAt);
    if (byUpdated !== 0) return byUpdated;
    // Desempate estable: sin esto, campañas con el mismo sello temporal podían
    // cambiar de orden entre una carga y otra (pop-ups "desordenados").
    return a.id.localeCompare(b.id);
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
      content: 'EcoPillco te acompaña con horarios, reportes y campañas ambientales en un solo lugar. Revisa el cronograma de tu zona y suma tu granito de arena.',
      type: 'institucional',
      audience: 'todos',
      imageUrl: null,
      pdfUrl: null,
      pdfName: '',
      frequency: 'apertura',
      intervalMinutes: CAMPAIGN_INTERVAL_DEFAULT,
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
      audience: 'todos',
      imageUrl: null,
      pdfUrl: null,
      pdfName: '',
      frequency: 'apertura',
      intervalMinutes: CAMPAIGN_INTERVAL_DEFAULT,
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
      audience: 'todos',
      imageUrl: null,
      pdfUrl: null,
      pdfName: '',
      frequency: 'diaria',
      intervalMinutes: CAMPAIGN_INTERVAL_DEFAULT,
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

/**
 * Tope de espera para la consulta remota de campañas. En el arranque en frío la
 * red (o Supabase) puede tardar en responder; sin este tope el pop-up esperaría
 * a una consulta lenta en lugar de caer a la copia local o de demostración.
 */
const REMOTE_FETCH_TIMEOUT_MS = 8000;

function raceWithTimeout<T>(promise: PromiseLike<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timer));
}

export async function fetchRemoteCampaigns(): Promise<Campaign[] | null> {
  try {
    const data = await raceWithTimeout(
      supabase
        .from(TABLE)
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(100)
        .then(({ data, error }) => (error ? null : data)),
      REMOTE_FETCH_TIMEOUT_MS,
      null,
    );
    if (!data) return null;
    return data.map((row) => normalizeCampaign(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

export type CampaignSource = 'supabase' | 'local' | 'demo';

/** Demo campaigns that used "once a day" before the frequency options existed. */
const LEGACY_WELCOME_IDS = new Set([
  '44444444-4444-4444-8444-444444444401',
  '44444444-4444-4444-8444-444444444402',
]);
const FREQUENCY_MIGRATION_KEY = 'ecopillco:campanas-frecuencia-v2';

/**
 * One-time migration of devices that cached the demo welcome campaign as
 * "diaria": it now behaves as "apertura" (shows on every app start), as the
 * administrator requested. The flag keeps later explicit edits untouched.
 */
async function migrateLegacyWelcomeFrequency(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(FREQUENCY_MIGRATION_KEY)) return;
    const cache = await readCampaignList(CACHE_KEY);
    if (cache) {
      let changed = false;
      const next = cache.map((item) => {
        if (LEGACY_WELCOME_IDS.has(item.id) && item.frequency === 'diaria') {
          changed = true;
          return { ...item, frequency: 'apertura' as const };
        }
        return item;
      });
      if (changed) await writeCampaignList(CACHE_KEY, next);
    }
    await AsyncStorage.setItem(FREQUENCY_MIGRATION_KEY, '1');
  } catch {
    // Frecuencia no crítica: si falla, se conserva la copia existente.
  }
}

/**
 * Supabase is authoritative, with local pending edits over it. When the table
 * does not exist (or the device is offline) the local copy and demo seeds keep
 * the module fully usable.
 */
export async function loadCampaigns(): Promise<{ campaigns: Campaign[]; source: CampaignSource }> {
  await migrateLegacyWelcomeFrequency();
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
    // Supabase es la fuente principal: las campañas de demostración solo se
    // usan cuando no hay datos remotos. Antes se mezclaban siempre y los
    // teléfonos seguían mostrando pop-ups de ejemplo que el panel no tenía.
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
    audience: normalizeAudience(input.audience),
    imageUrl: input.imageUrl?.trim() || null,
    pdfUrl: input.pdfUrl?.trim() || null,
    pdfName: input.pdfName.trim(),
    frequency: input.frequency,
    intervalMinutes: normalizeInterval(input.intervalMinutes),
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
 * admin policies are not deployed, the image is embedded as a data URL so the
 * campaign still displays on other devices.
 */
export async function uploadCampaignBanner(uri: string, userId: string): Promise<string | null> {
  if (isRemoteImage(uri)) return uri;
  const uploaded = await uploadImage({
    uri,
    bucket: BUCKET,
    label: 'El banner',
    path: (extension) => safeUploadName(userId || 'admin', extension),
  });
  if (uploaded) return uploaded;
  return localImageDataUrl(uri);
}

/**
 * Sube el PDF adjunto de un pop-up al bucket `campanas`. Los PDF no se pueden
 * incrustar como data URL: si la subida falla devuelve `null` para que el
 * panel muestre el error y no guarde una ruta local inaccesible en otros
 * dispositivos.
 */
export async function uploadCampaignPdf(uri: string, userId: string): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  return uploadPdf({
    uri,
    bucket: BUCKET,
    label: 'El PDF del pop-up',
    path: (extension) => safeUploadName(userId || 'admin', extension, 'popup-'),
  });
}

/* -------------------------- Citizen frequency gate ------------------------ */

let sessionCampaigns = new Set<string>();
let sessionOwner: string | null = null;

function beginCampaignSession(userId: string) {
  if (sessionOwner === userId) return;
  sessionOwner = userId;
  sessionCampaigns = new Set();
}

/**
 * Starts a new display session (for example after a login) so campaigns with
 * frequency `apertura` are shown again on the next check. Resets the owner too
 * so a stale session from a previous user or a partial reset cannot leak the
 * in-memory "already shown" set into the next session.
 */
export function resetCampaignSession() {
  sessionOwner = null;
  sessionCampaigns = new Set();
}

/** Last time the citizen saw each campaign, in epoch milliseconds. */
type SeenMap = Record<string, number>;

function seenTimestamp(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value) return 0;
  // Older versions stored the local date stamp (YYYY-MM-DD) instead of a time.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])).getTime();
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function readSeen(userId: string): Promise<SeenMap> {
  try {
    const raw = await AsyncStorage.getItem(`${SEEN_PREFIX}${userId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const entries = Object.entries(parsed as Record<string, unknown>)
      .map(([id, value]) => [id, seenTimestamp(value)] as const)
      .filter(([, timestamp]) => timestamp > 0);
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

/**
 * Caché en memoria de lo ya mostrado por usuario. Se actualiza al instante al
 * presentar cada aviso y las escrituras se encadenan, así dos pop-ups seguidos
 * no se pisan entre sí ni vuelven a mostrarse por una lectura tardía.
 */
const seenCache = new Map<string, SeenMap>();
const seenLoading = new Map<string, Promise<SeenMap>>();
const seenWriteQueue = new Map<string, Promise<void>>();

async function loadSeen(userId: string): Promise<SeenMap> {
  const cached = seenCache.get(userId);
  if (cached) return cached;
  const pending = seenLoading.get(userId);
  if (pending) return pending;
  const request = readSeen(userId)
    .then((seen) => {
      seenCache.set(userId, seen);
      return seen;
    })
    .finally(() => { seenLoading.delete(userId); });
  seenLoading.set(userId, request);
  return request;
}

function persistSeen(userId: string, seen: SeenMap): Promise<void> {
  const snapshot = JSON.stringify(seen);
  const previous = seenWriteQueue.get(userId) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => AsyncStorage.setItem(`${SEEN_PREFIX}${userId}`, snapshot))
    .catch(() => undefined);
  seenWriteQueue.set(userId, next);
  return next;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Applies the configured frequency rule for one campaign. */
export function isCampaignDue(
  campaign: Campaign,
  lastShown: number | undefined,
  sessionSeen: Set<string>,
  now = new Date(),
): boolean {
  if (campaign.frequency === 'apertura') return !sessionSeen.has(campaign.id);
  if (campaign.frequency === 'unica') return !lastShown;
  if (!lastShown) return true;
  if (campaign.frequency === 'diaria') {
    return campaignDateStamp(now) !== campaignDateStamp(new Date(lastShown));
  }
  if (campaign.frequency === 'semanal') return now.getTime() - lastShown >= 7 * DAY_MS;
  return now.getTime() - lastShown >= clampIntervalMinutes(campaign.intervalMinutes) * 60 * 1000;
}

/** First campaign that the citizen or driver should see, respecting audience, date range and frequency. */
export async function pickCampaignForUser(
  userId: string,
  campaigns: Campaign[],
  role: 'ciudadano' | 'conductor' = 'ciudadano',
): Promise<Campaign | null> {
  const due = await listCampaignsForUser(userId, campaigns, role);
  return due[0] ?? null;
}

/**
 * Todas las campañas que el ciudadano o conductor debe ver ahora, en orden de
 * presentación. El pop-up las muestra una tras otra para no saltarse ninguna
 * campaña activa cuando hay varias.
 */
export async function listCampaignsForUser(
  userId: string,
  campaigns: Campaign[],
  role: 'ciudadano' | 'conductor' = 'ciudadano',
): Promise<Campaign[]> {
  beginCampaignSession(userId);
  const today = campaignDateStamp();
  const seen = await loadSeen(userId);
  const seenIds = new Set<string>();
  const live = sortCampaigns(campaigns.filter((campaign) => {
    if (!isCampaignLive(campaign, today)) return false;
    if (campaign.audience !== 'todos' && campaign.audience !== role) return false;
    if (seenIds.has(campaign.id)) return false;
    seenIds.add(campaign.id);
    return true;
  }));

  return live.filter((campaign) => isCampaignDue(campaign, seen[campaign.id], sessionCampaigns));
}

/** Marks the campaign at display time, so closing the app does not repeat it. */
export async function markCampaignShown(userId: string, campaign: Campaign): Promise<void> {
  beginCampaignSession(userId);
  if (campaign.frequency === 'apertura') {
    sessionCampaigns.add(campaign.id);
    return;
  }
  const seen = await loadSeen(userId);
  seen[campaign.id] = Date.now();
  // Keep the history bounded; the newest entries win.
  const entries = Object.entries(seen).sort((a, b) => b[1] - a[1]).slice(0, 250);
  for (const key of Object.keys(seen)) delete seen[key];
  for (const [key, value] of entries) seen[key] = value;
  await persistSeen(userId, seen);
}

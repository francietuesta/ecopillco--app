import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { isRemoteImage } from '@/lib/remote-image';
import {
  addDaysToStamp, campaignDateStamp, formatCampaignDate, isValidCampaignDate, type CampaignStatus,
} from '@/lib/campaigns';

/* ---------------------------------------------------------------------------
 * Módulo 4 · Campañas de beneficios.
 *
 * El administrador crea campañas comerciales (comercio, descuento, código y
 * vigencia) que aparecen como beneficios en la app del ciudadano. Se guardan en
 * `campanas_beneficios`; si la tabla todavía no existe, la app usa la copia
 * local y los ejemplos de demostración.
 * ------------------------------------------------------------------------- */

export type BenefitCategory = 'comercios' | 'servicios' | 'eventos';
export type BenefitStatus = CampaignStatus;

export type BenefitCampaign = {
  id: string;
  /** Comercio o iniciativa aliada. */
  store: string;
  /** Descuento o beneficio visible, por ejemplo "15% OFF" o "Ingreso libre". */
  discount: string;
  description: string;
  category: BenefitCategory;
  district: string;
  /** Local calendar date in YYYY-MM-DD format. */
  startDate: string;
  /** Local calendar date in YYYY-MM-DD format; inclusive. */
  endDate: string;
  code: string;
  imageUrl: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BenefitDraft = Omit<BenefitCampaign, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: string;
};

export const BENEFIT_CATEGORIES: {
  id: BenefitCategory;
  label: string;
  icon: string;
  tint: string;
}[] = [
  { id: 'comercios', label: 'Comercios', icon: '🛍️', tint: '#E8F1FE' },
  { id: 'servicios', label: 'Servicios', icon: '🧼', tint: '#E9F1FE' },
  { id: 'eventos', label: 'Eventos', icon: '🎪', tint: '#FEF0DE' },
];

export const BENEFIT_DISTRICTS = ['Pillcomarca', 'Amarilis', 'Huánuco', 'Cayhuayna'];

export function benefitCategoryMeta(category: BenefitCategory) {
  return BENEFIT_CATEGORIES.find((item) => item.id === category) ?? BENEFIT_CATEGORIES[0];
}

export function benefitCategoryLabel(category: BenefitCategory): string {
  return benefitCategoryMeta(category).label;
}

export function benefitDateRange(campaign: Pick<BenefitCampaign, 'startDate' | 'endDate'>): string {
  return `${formatCampaignDate(campaign.startDate)} – ${formatCampaignDate(campaign.endDate)}`;
}

export function benefitStatus(
  campaign: Pick<BenefitCampaign, 'active' | 'startDate' | 'endDate'>,
  today = campaignDateStamp(),
): BenefitStatus {
  if (!campaign.active) return 'desactivada';
  if (today < campaign.startDate) return 'programada';
  if (today > campaign.endDate) return 'vencida';
  return 'activa';
}

export function isBenefitLive(campaign: BenefitCampaign, today = campaignDateStamp()): boolean {
  return benefitStatus(campaign, today) === 'activa';
}

/* ------------------------------- Validation ------------------------------- */

export function validateBenefitDraft(draft: BenefitDraft): string | null {
  const store = draft.store.trim();
  const discount = draft.discount.trim();
  if (store.length < 2) return 'Escribe el nombre del comercio o iniciativa (mínimo 2 caracteres).';
  if (store.length > 120) return 'El nombre del comercio no puede superar los 120 caracteres.';
  if (discount.length < 2) return 'Escribe el beneficio o descuento, por ejemplo "15% OFF".';
  if (discount.length > 60) return 'El beneficio no puede superar los 60 caracteres.';
  if (draft.description.trim().length > 500) return 'La descripción no puede superar los 500 caracteres.';
  if (!BENEFIT_CATEGORIES.some((item) => item.id === draft.category)) return 'Selecciona una categoría válida.';
  if (!draft.district.trim()) return 'Indica el distrito del beneficio.';
  if (draft.district.trim().length > 60) return 'El distrito no puede superar los 60 caracteres.';
  if (!isValidCampaignDate(draft.startDate)) return 'La fecha de inicio debe usar el formato AAAA-MM-DD.';
  if (!isValidCampaignDate(draft.endDate)) return 'La fecha de fin debe usar el formato AAAA-MM-DD.';
  if (draft.endDate < draft.startDate) return 'La fecha de fin debe ser igual o posterior a la fecha de inicio.';
  if (draft.code.trim().length > 60) return 'El código del beneficio no puede superar los 60 caracteres.';
  const image = draft.imageUrl?.trim();
  if (image && !/^(https?:\/\/|blob:|data:|file:)/i.test(image)) {
    return 'La imagen debe ser una URL http(s) o un archivo seleccionado desde tu dispositivo.';
  }
  return null;
}

/* ------------------------------ Draft helpers ----------------------------- */

export function emptyBenefitDraft(): BenefitDraft {
  return {
    store: '',
    discount: '',
    description: '',
    category: 'comercios',
    district: 'Pillcomarca',
    startDate: campaignDateStamp(),
    endDate: addDaysToStamp(60),
    code: '',
    imageUrl: null,
    active: true,
  };
}

export function draftFromBenefit(campaign: BenefitCampaign): BenefitDraft {
  return {
    id: campaign.id,
    store: campaign.store,
    discount: campaign.discount,
    description: campaign.description,
    category: campaign.category,
    district: campaign.district,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    code: campaign.code,
    imageUrl: campaign.imageUrl,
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

function normalizeCategory(value: unknown): BenefitCategory {
  return BENEFIT_CATEGORIES.some((item) => item.id === value) ? value as BenefitCategory : 'comercios';
}

function normalizeDate(value: unknown): string {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (match && isValidCampaignDate(match[1])) return match[1];
  }
  return campaignDateStamp();
}

function normalizeBenefit(row: Record<string, unknown>): BenefitCampaign {
  const createdAt = text(row.created_at ?? row.createdAt, new Date().toISOString());
  return {
    id: text(row.id) || localId(),
    store: text(row.comercio ?? row.store, 'Comercio aliado'),
    discount: text(row.descuento ?? row.discount, 'Beneficio'),
    description: text(row.descripcion ?? row.description),
    category: normalizeCategory(row.categoria ?? row.category),
    district: text(row.distrito ?? row.district, 'Pillcomarca'),
    startDate: normalizeDate(row.vigencia_inicio ?? row.startDate),
    endDate: normalizeDate(row.vigencia_fin ?? row.endDate),
    code: text(row.codigo ?? row.code),
    imageUrl: typeof (row.imagen_url ?? row.imageUrl) === 'string' && (row.imagen_url ?? row.imageUrl)
      ? String(row.imagen_url ?? row.imageUrl)
      : null,
    active: row.activa === undefined && row.active === undefined ? true : Boolean(row.activa ?? row.active),
    createdAt,
    updatedAt: text(row.updated_at ?? row.updatedAt, createdAt),
  };
}

function toRow(campaign: BenefitCampaign) {
  return {
    id: campaign.id,
    comercio: campaign.store,
    descuento: campaign.discount,
    descripcion: campaign.description,
    categoria: campaign.category,
    distrito: campaign.district,
    vigencia_inicio: campaign.startDate,
    vigencia_fin: campaign.endDate,
    codigo: campaign.code,
    imagen_url: isRemoteImage(campaign.imageUrl) ? campaign.imageUrl : null,
    activa: campaign.active,
    created_at: campaign.createdAt,
    updated_at: campaign.updatedAt,
  };
}

/* --------------------------------- Sorting -------------------------------- */

const STATUS_ORDER: Record<BenefitStatus, number> = { activa: 0, programada: 1, vencida: 2, desactivada: 3 };

export function sortBenefitCampaigns(list: BenefitCampaign[]): BenefitCampaign[] {
  return [...list].sort((a, b) => {
    const byStatus = STATUS_ORDER[benefitStatus(a)] - STATUS_ORDER[benefitStatus(b)];
    if (byStatus !== 0) return byStatus;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

/* ------------------------------- Persistence ------------------------------ */

const CACHE_KEY = 'ecopillco:campanas-beneficios:v1';
const PENDING_KEY = 'ecopillco:campanas-beneficios-pendientes:v1';
const HIDDEN_KEY = 'ecopillco:campanas-beneficios-ocultas:v1';
const TABLE = 'campanas_beneficios';

export type BenefitSource = 'supabase' | 'local' | 'demo';

async function readBenefitList(key: string): Promise<BenefitCampaign[] | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((row) => normalizeBenefit(row))
      .slice(0, 100);
  } catch {
    return null;
  }
}

async function writeBenefitList(key: string, list: BenefitCampaign[]): Promise<void> {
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

/** Beneficios de demostración hasta que el distrito publique los suyos. */
export function seedBenefitCampaigns(): BenefitCampaign[] {
  const now = new Date().toISOString();
  return [
    {
      id: '55555555-5555-4555-8555-555555555501',
      store: 'EcoMarket Los Pinos',
      discount: '15% OFF',
      description: 'En productos ecológicos y biodegradables.',
      category: 'comercios',
      district: 'Pillcomarca',
      startDate: addDaysToStamp(-15),
      endDate: addDaysToStamp(45),
      code: 'ECO-PINOS-15',
      imageUrl: null,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555502',
      store: 'LavaCar El Trébol',
      discount: '20% OFF',
      description: 'Lavado ecológico vehicular con ahorro de agua.',
      category: 'servicios',
      district: 'Pillcomarca',
      startDate: addDaysToStamp(-15),
      endDate: addDaysToStamp(30),
      code: 'TREBOL-20OFF',
      imageUrl: null,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555503',
      store: 'Feria Verde Municipal',
      discount: 'Ingreso libre',
      description: 'Intercambia botellas plásticas por plantas y abono orgánico.',
      category: 'eventos',
      district: 'Huánuco',
      startDate: addDaysToStamp(-5),
      endDate: addDaysToStamp(20),
      code: 'FERIA-VERDE-2026',
      imageUrl: null,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '55555555-5555-4555-8555-555555555504',
      store: 'Café Orgánico Pillco',
      discount: '10% OFF',
      description: 'En bebidas calientes presentando tu constancia de reciclaje.',
      category: 'comercios',
      district: 'Pillcomarca',
      startDate: addDaysToStamp(-15),
      endDate: addDaysToStamp(60),
      code: 'CAFE-VERDE-10',
      imageUrl: null,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function fetchRemoteBenefitCampaigns(): Promise<BenefitCampaign[] | null> {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error || !data) return null;
    return data.map((row) => normalizeBenefit(row as Record<string, unknown>));
  } catch {
    return null;
  }
}

/**
 * Supabase es la fuente principal, con los cambios locales pendientes encima.
 * Si la tabla no existe o no hay conexión, la copia local y los ejemplos
 * mantienen la sección de beneficios funcionando.
 */
export async function loadBenefitCampaigns(): Promise<{ campaigns: BenefitCampaign[]; source: BenefitSource }> {
  const [remote, cache, pending, hidden] = await Promise.all([
    fetchRemoteBenefitCampaigns(),
    readBenefitList(CACHE_KEY),
    readBenefitList(PENDING_KEY),
    readHidden(),
  ]);
  const hiddenIds = new Set(hidden);
  const pendingList = (pending ?? []).filter((item) => !hiddenIds.has(item.id));

  if (remote) {
    const pendingIds = new Set(pendingList.map((item) => item.id));
    const remoteIds = new Set(remote.map((item) => item.id));
    const demos = new Map(seedBenefitCampaigns().map((item) => [item.id, item] as const));
    for (const item of cache ?? []) {
      if (item.id.startsWith('55555555-')) demos.set(item.id, item);
    }
    const demoList = [...demos.values()].filter((item) =>
      !hiddenIds.has(item.id) && !remoteIds.has(item.id) && !pendingIds.has(item.id));
    const merged = sortBenefitCampaigns([
      ...remote.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
      ...pendingList,
      ...demoList,
    ]);
    await writeBenefitList(CACHE_KEY, merged).catch(() => undefined);
    return { campaigns: merged, source: pendingList.length ? 'local' : 'supabase' };
  }

  const base = cache ?? seedBenefitCampaigns();
  const pendingIds = new Set(pendingList.map((item) => item.id));
  const merged = sortBenefitCampaigns([
    ...pendingList,
    ...base.filter((item) => !pendingIds.has(item.id) && !hiddenIds.has(item.id)),
  ]);
  if (!cache) await writeBenefitList(CACHE_KEY, merged).catch(() => undefined);
  return { campaigns: merged, source: cache ? 'local' : 'demo' };
}

export async function saveBenefitCampaign(input: BenefitDraft): Promise<{ campaign: BenefitCampaign; synced: boolean }> {
  const [cache, pending] = await Promise.all([readBenefitList(CACHE_KEY), readBenefitList(PENDING_KEY)]);
  const existing = (cache ?? []).find((item) => item.id === input.id)
    ?? (pending ?? []).find((item) => item.id === input.id);
  const now = new Date().toISOString();
  const campaign: BenefitCampaign = {
    id: input.id || localId(),
    store: input.store.trim(),
    discount: input.discount.trim(),
    description: input.description.trim(),
    category: normalizeCategory(input.category),
    district: input.district.trim() || 'Pillcomarca',
    startDate: input.startDate,
    endDate: input.endDate,
    code: input.code.trim(),
    imageUrl: input.imageUrl?.trim() || null,
    active: input.active,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  const nextCache = [campaign, ...(cache ?? []).filter((item) => item.id !== campaign.id)];
  await writeBenefitList(CACHE_KEY, nextCache);
  const hidden = await readHidden();
  if (hidden.includes(campaign.id)) await writeHidden(hidden.filter((id) => id !== campaign.id));

  const { error } = await supabase
    .from(TABLE)
    .upsert(toRow(campaign), { onConflict: 'id' });

  const nextPending = (pending ?? []).filter((item) => item.id !== campaign.id);
  await writeBenefitList(PENDING_KEY, error ? [campaign, ...nextPending] : nextPending);
  return { campaign, synced: !error };
}

export async function deleteBenefitCampaign(id: string): Promise<{ synced: boolean }> {
  const [cache, pending, hidden] = await Promise.all([
    readBenefitList(CACHE_KEY),
    readBenefitList(PENDING_KEY),
    readHidden(),
  ]);
  await writeBenefitList(CACHE_KEY, (cache ?? []).filter((item) => item.id !== id));
  await writeBenefitList(PENDING_KEY, (pending ?? []).filter((item) => item.id !== id));
  await writeHidden([...hidden, id]);

  const { error } = await supabase.from(TABLE).delete().eq('id', id);
  return { synced: !error };
}

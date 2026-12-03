import { supabase } from '@/lib/supabase';
import type { Role } from '@/lib/session';
import { assignedDemoRoute, type DemoRoute } from '@/lib/georeferencing';
import { homeRoute, loadHomeAddress, type HomeAddress } from '@/lib/home-address';
import { fetchReportsForUser, type Report } from '@/lib/reports';
import { fetchFieldRecords, summarizeFieldRecords, type FieldSummary } from '@/lib/field-records';
import { fetchWeighings, summarizeWeighings, type WeighingSummary } from '@/lib/weighing';
import { fetchWasteTyping, summarizeWasteTyping, type WasteTypingSummary } from '@/lib/waste-typing';
import { isSegregationPreviewAccount, SEGREGATION_PREVIEW_CODE } from '@/lib/preview-citizen';

/**
 * Datos completos de la cuenta que se muestran en «Mi perfil».
 *
 * La fila de `usuarios` es la fuente de verdad de los datos personales. El
 * domicilio, los reportes y los resúmenes operativos se cargan por separado y
 * de forma tolerante a fallos: si una tabla o una política todavía no está
 * desplegada, la sección se oculta o muestra «sin datos» sin romper el perfil.
 */

export type AccountDetails = {
  id: string;
  nombre: string;
  email: string;
  rol: Role;
  activo: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
  dni: string | null;
  fechaNacimiento: string | null;
  telefono: string | null;
  departamento: string | null;
  provincia: string | null;
  distrito: string | null;
  codigoSegregacion: string | null;
};

export type AccountData = {
  details: AccountDetails;
  route: DemoRoute | null;
  home: HomeAddress | null;
  homeInfo: DemoRoute | null;
  reports: Report[];
  fieldSummary: FieldSummary | null;
  weighingSummary: WeighingSummary | null;
  wasteSummary: WasteTypingSummary | null;
};

type SessionProfile = {
  id: string;
  name: string;
  role: Role;
  email?: string;
};

function normalizeRole(value: unknown, fallback: Role): Role {
  const text = String(value ?? '').trim().toLowerCase();
  if (text.includes('admin')) return 'administrativo';
  if (text.includes('conductor') || text.includes('recolector')) return 'conductor';
  if (text.includes('ciudadano')) return 'ciudadano';
  return fallback;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function fallbackDetails(profile: SessionProfile): AccountDetails {
  return {
    id: profile.id,
    nombre: profile.name?.trim() || 'Usuario',
    email: profile.email?.trim() || '',
    rol: profile.role,
    activo: true,
    createdAt: null,
    lastSignInAt: null,
    dni: null,
    fechaNacimiento: null,
    telefono: null,
    departamento: null,
    provincia: null,
    distrito: null,
    codigoSegregacion: previewSegregationCode(profile.email),
  };
}

/** Código ilustrativo de la cuenta de vista previa cuando aún no tiene uno real. */
function previewSegregationCode(email?: string | null): string | null {
  return isSegregationPreviewAccount(email) ? SEGREGATION_PREVIEW_CODE : null;
}

/** Own `usuarios` row with a graceful fallback to the session profile. */
export async function loadAccountDetails(profile: SessionProfile): Promise<AccountDetails> {
  try {
    const { data, error } = await supabase
      .from('usuarios')
      .select('*')
      .eq('id', profile.id)
      .maybeSingle();
    if (error || !data) return fallbackDetails(profile);
    const row = data as Record<string, unknown>;
    let createdAt = typeof row.created_at === 'string' ? row.created_at : null;
    let lastSignInAt: string | null = null;
    try {
      const { data: auth } = await supabase.auth.getSession();
      lastSignInAt = auth.session?.user.last_sign_in_at ?? null;
      if (!createdAt) createdAt = auth.session?.user.created_at ?? null;
    } catch {
      lastSignInAt = null;
    }
    return {
      id: text(row.id, profile.id),
      nombre: text(row.nombre, profile.name?.trim() || 'Usuario'),
      email: text(row.email, profile.email?.trim() || ''),
      rol: normalizeRole(row.rol, profile.role),
      activo: row.activo === undefined || row.activo === null ? true : Boolean(row.activo),
      createdAt,
      lastSignInAt,
      dni: text(row.dni) || null,
      fechaNacimiento: typeof row.fecha_nacimiento === 'string' ? row.fecha_nacimiento : null,
      telefono: text(row.telefono) || null,
      departamento: text(row.departamento) || null,
      provincia: text(row.provincia) || null,
      distrito: text(row.distrito) || null,
      codigoSegregacion: text(row.codigo_segregacion) || previewSegregationCode(profile.email),
    };
  } catch {
    return fallbackDetails(profile);
  }
}

export function formatAccountDate(value: string | null | undefined): string {
  if (!value) return 'No disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No disponible';
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit', month: 'long', year: 'numeric',
  }).format(date);
}

export async function loadAccountData(profile: SessionProfile): Promise<AccountData> {
  const details = await loadAccountDetails(profile);

  if (profile.role === 'conductor') {
    const [field, weighing, waste] = await Promise.allSettled([
      fetchFieldRecords(profile.id),
      fetchWeighings(profile.id),
      fetchWasteTyping(profile.id),
    ]);
    return {
      details,
      route: assignedDemoRoute(profile.id),
      home: null,
      homeInfo: null,
      reports: [],
      fieldSummary: field.status === 'fulfilled' ? summarizeFieldRecords(field.value) : null,
      weighingSummary: weighing.status === 'fulfilled' ? summarizeWeighings(weighing.value) : null,
      wasteSummary: waste.status === 'fulfilled' ? summarizeWasteTyping(waste.value) : null,
    };
  }

  if (profile.role === 'ciudadano') {
    const [home, reports] = await Promise.allSettled([
      loadHomeAddress(profile.id),
      fetchReportsForUser(profile.id),
    ]);
    const savedHome = home.status === 'fulfilled' ? home.value : null;
    let route: DemoRoute | null = null;
    if (savedHome) {
      try { route = homeRoute(savedHome); } catch { route = null; }
    }
    return {
      details,
      route: null,
      home: savedHome,
      homeInfo: route,
      reports: reports.status === 'fulfilled' ? reports.value : [],
      fieldSummary: null,
      weighingSummary: null,
      wasteSummary: null,
    };
  }

  return {
    details,
    route: null,
    home: null,
    homeInfo: null,
    reports: [],
    fieldSummary: null,
    weighingSummary: null,
    wasteSummary: null,
  };
}

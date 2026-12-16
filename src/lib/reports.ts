import { supabase } from '@/lib/supabase';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';
import { uploadImage } from '@/lib/storage-upload';
import { safeUploadName } from '@/lib/upload-guard';

export const REPORT_WASTE_TYPES = [
  { id: 'bolsa-domiciliario', label: 'Bolsa domiciliaria' },
  { id: 'montículo-grande', label: 'Montículo grande' },
  { id: 'escombros-desmonte', label: 'Escombros / desmonte' },
  { id: 'residuos-mixteados', label: 'Residuos mezclados' },
  { id: 'otros', label: 'Otros' },
] as const;

export type ReportWasteType = (typeof REPORT_WASTE_TYPES)[number]['id'];

export function reportWasteLabel(value?: string): string {
  if (!value) return '';
  return REPORT_WASTE_TYPES.find((item) => item.id === value)?.label ?? value;
}

export type Report = {
  id: string;
  descripcion: string;
  lat: number;
  lng: number;
  usuario_id?: string;
  created_at?: string;
  /** Nuevos campos del Módulo 5 */
  volumen?: string;
  tipo_desecho?: ReportWasteType;
  estado?: 'pendiente' | 'validado' | 'en_atencion' | 'atendido';
  /** Quién envió el reporte: un vecino o un conductor en su jornada. */
  rol?: 'ciudadano' | 'conductor';
  foto_url?: string;
  urgencia?: 'alta' | 'media' | 'baja';
  cuadrilla?: string;
  vehiculo?: string;
  asignado_a?: string;
  asignado_usuario_id?: string | null;
  despachado_en?: string;
  despachado_por?: string;
  nota_despacho?: string;
};

export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await supabase.from('reportes').select('*').order('created_at', { ascending: false }).limit(150);
  if (error) throw error;
  return (data || []).map((row) => normalizeReport(row as Record<string, unknown>));
}

function normalizeReport(row: Record<string, unknown>): Report {
  return {
    ...(row as unknown as Report),
    descripcion: String(row.descripcion || 'Reporte sin descripción'),
    estado: String(row.estado || 'pendiente') as Report['estado'],
    lat: Number(row.lat),
    lng: Number(row.lng),
    volumen: String(row.volumen || ''),
    tipo_desecho: String(row.tipo_desecho || '') as Report['tipo_desecho'],
    foto_url: String(row.foto_url || ''),
    urgencia: (row.urgencia === 'alta' || row.urgencia === 'baja' ? row.urgencia : 'media') as Report['urgencia'],
    cuadrilla: String(row.cuadrilla || ''),
    vehiculo: String(row.vehiculo || ''),
    asignado_a: String(row.asignado_a || ''),
    asignado_usuario_id: row.asignado_usuario_id ? String(row.asignado_usuario_id) : null,
    despachado_en: row.despachado_en ? String(row.despachado_en) : undefined,
    despachado_por: row.despachado_por ? String(row.despachado_por) : undefined,
    nota_despacho: String(row.nota_despacho || ''),
  };
}

/** Reports created by the signed-in citizen, used by the account screen. */
export async function fetchReportsForUser(userId: string): Promise<Report[]> {
  const { data, error } = await supabase
    .from('reportes')
    .select('*')
    .eq('usuario_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []).map((row) => normalizeReport(row as Record<string, unknown>));
}

export async function createReport(
  description: string,
  coordinate: Coordinate,
  userId: string,
  tipo_desecho?: string,
  fotoUrl?: string | null,
  rol: 'ciudadano' | 'conductor' = 'ciudadano',
): Promise<void> {
  if (!isCoordinate(coordinate)) throw new Error('Selecciona una ubicación válida en el mapa.');
  if (description.trim().length < 10 || description.trim().length > 600) throw new Error('Describe el problema usando entre 10 y 600 caracteres.');
  const payload: Record<string, unknown> = {
    descripcion: description.trim(), lat: coordinate.latitude, lng: coordinate.longitude,
    usuario_id: userId, estado: 'pendiente', tipo_desecho, rol,
    ...(fotoUrl ? { foto_url: fotoUrl } : {}),
  };
  let { error } = await supabase.from('reportes').insert(payload);
  if (error && /foto_url/i.test(`${error.message} ${error.details || ''}`)) {
    delete payload.foto_url;
    ({ error } = await supabase.from('reportes').insert(payload));
  }
  if (error) {
    if (error.code === '54000' || /DEMASIADOS_REPORTES/i.test(`${error.message} ${error.details || ''}`)) {
      throw new Error('Enviaste demasiados reportes en poco tiempo. Espera unos minutos antes de volver a intentarlo.');
    }
    if (error.code === '42501') throw new Error('Tu cuenta no tiene permiso para guardar reportes. La administración debe aplicar las políticas de acceso de EcoPillco.');
    if (error.code === 'PGRST204' || error.code === '42P01') throw new Error('La base de datos necesita la migración de fotos y reportes. Ejecuta supabase/migrations/202612120001_photos_all_sections.sql en Supabase.');
    throw new Error('No se pudo enviar el reporte. Tus datos siguen aquí para volver a intentarlo.');
  }
}

/** Sube la foto de una alerta ciudadana al bucket público `reportes`. */
export async function uploadReportPhoto(uri: string, userId: string): Promise<string | null> {
  const uploaded = await uploadImage({
    uri,
    bucket: 'reportes',
    label: 'La foto del reporte',
    path: (extension) => `alertas/${safeUploadName(userId, extension)}`,
  });
  if (uploaded) return uploaded;

  // Algunas instalaciones no tienen el bucket `reportes`; se usa el bucket
  // de evidencias que ya existe en las migraciones.
  return uploadImage({
    uri,
    bucket: 'evidencias',
    label: 'La foto del reporte',
    path: (extension) => safeUploadName(userId, extension),
  });
}

/** Elimina una alerta de residuos desde el panel administrativo. */
export async function deleteReport(id: string): Promise<void> {
  const { data, error } = await supabase.from('reportes').delete().eq('id', id).select('id');
  if (error) {
    if (error.code === '42501') {
      throw new Error('Tu cuenta no tiene permiso para eliminar reportes. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en Supabase.');
    }
    if (error.code === 'PGRST204') {
      throw new Error('La tabla de reportes aún no está disponible.');
    }
    throw new Error('No se pudo eliminar el reporte. Revisa la conexión y tus permisos.');
  }
  if (!data || !data.length) {
    throw new Error('El reporte no se eliminó: falta permiso de borrado en Supabase. Ejecuta supabase/aplicar_eliminar_reportes_dashboard.sql en el SQL Editor.');
  }
}

export type FieldAccount = { id: string; nombre: string; rol: string };

/** Cuentas de conductor/cuadrilla que el panel puede asignar a un despacho. */
export async function fetchFieldAccounts(): Promise<FieldAccount[]> {
  const { data, error } = await supabase.rpc('ecopillco_field_accounts');
  if (error) throw error;
  return (data || []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    nombre: String(row.nombre || 'Cuadrilla'),
    rol: String(row.rol || 'cuadrilla'),
  }));
}

/** Despacha una alerta a una cuadrilla y deja el registro en el reporte. */
export async function dispatchReport(id: string, input: {
  urgencia: 'alta' | 'media' | 'baja';
  cuadrilla: string;
  vehiculo: string;
  asignadoA: string;
  asignadoId?: string | null;
  nota: string;
  descripcion?: string;
  despachadoPor?: string | null;
}): Promise<void> {
  const { error } = await supabase.from('reportes').update({
    estado: 'en_atencion',
    urgencia: input.urgencia,
    cuadrilla: input.cuadrilla.trim(),
    vehiculo: input.vehiculo.trim(),
    asignado_a: input.asignadoA.trim(),
    asignado_usuario_id: input.asignadoId || null,
    nota_despacho: input.nota.trim(),
    despachado_en: new Date().toISOString(),
    despachado_por: input.despachadoPor || null,
  }).eq('id', id);
  if (error) {
    if (error.code === 'PGRST204' || error.code === '42703') {
      throw new Error('Falta aplicar la migración de despacho para guardar estos campos.');
    }
    throw new Error('No se pudo despachar el reporte. Revisa la conexión y tus permisos.');
  }

  // Aviso para los conductores. Si la tabla de notificaciones no existe o
  // falla, el despacho ya quedó guardado y no se pierde.
  try {
    const now = new Date().toISOString();
    const description = (input.descripcion || 'Reporte ciudadano').trim().slice(0, 180);
    await supabase.from('notificaciones').insert({
      titulo: `Nuevo despacho · urgencia ${input.urgencia}`,
      contenido: `${description}. Cuadrilla: ${input.cuadrilla || input.asignadoA || 'por asignar'}. Vehículo: ${input.vehiculo || 'por asignar'}.`,
      tipo: 'alerta',
      // "personal" es el valor heredado que la app interpreta como conductores.
      para: 'personal',
      usuario_id: input.asignadoId || null,
      sector: input.cuadrilla || input.asignadoA || null,
      leido: false,
      fecha_enviado: now,
      created_at: now,
    });
  } catch {
    // El despacho no depende de la notificación.
  }
}
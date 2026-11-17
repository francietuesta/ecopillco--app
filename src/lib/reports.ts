import { supabase } from '@/lib/supabase';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';
import type { Report } from '@/lib/models';

export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await supabase.from('reportes').select('*').order('created_at', { ascending: false }).limit(150);
  if (error) throw error;
  return (data || []).map((r) => ({ ...r, descripcion: String(r.descripcion || 'Reporte sin descripción'), estado: String(r.estado || 'pendiente'), lat: Number(r.lat), lng: Number(r.lng) }));
}

export async function createReport(description: string, coordinate: Coordinate, userId: string): Promise<void> {
  if (!isCoordinate(coordinate)) throw new Error('Selecciona una ubicación válida en el mapa.');
  if (description.trim().length < 10 || description.trim().length > 600) throw new Error('Describe el problema usando entre 10 y 600 caracteres.');
  const { error } = await supabase.from('reportes').insert({
    descripcion: description.trim(), lat: coordinate.latitude, lng: coordinate.longitude,
    estado: 'pendiente', usuario_id: userId,
  });
  if (error) {
    if (error.code === '42501') throw new Error('Tu cuenta no tiene permiso para guardar reportes. La administración debe aplicar las políticas de acceso de EcoPillco.');
    if (error.code === 'PGRST204' || error.code === '42P01') throw new Error('La base de datos necesita la migración del Módulo 1 para guardar los reportes.');
    throw new Error('No se pudo enviar el reporte. Tus datos siguen aquí para volver a intentarlo.');
  }
}

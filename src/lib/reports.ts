import { supabase } from '@/lib/supabase';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';

export type Report = {
  id: string;
  descripcion: string;
  lat: number;
  lng: number;
  usuario_id?: string;
  created_at?: string;
  /** Nuevos campos del Módulo 5 */
  volumen?: string;
  tipo_desecho?: 'bolsa-domiciliario' | 'montículo-grande' | 'escombros-desmonte' | 'residuos-mixteados';
  estado?: 'pendiente' | 'validado' | 'en_atencion' | 'atendido';
  foto_url?: string;
};

export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await supabase.from('reportes').select('*').order('created_at', { ascending: false }).limit(150);
  if (error) throw error;
  return (data || []).map((r) => ({
    ...r,
    descripcion: String(r.descripcion || 'Reporte sin descripción'),
    estado: String(r.estado || 'pendiente'),
    lat: Number(r.lat),
    lng: Number(r.lng),
    volumen: String(r.volumen || ''),
    tipo_desecho: String(r.tipo_desecho || ''),
    foto_url: String(r.foto_url || ''),
  }));
}

export async function createReport(description: string, coordinate: Coordinate, userId: string, volumen?: string, tipo_desecho?: string): Promise<void> {
  if (!isCoordinate(coordinate)) throw new Error('Selecciona una ubicación válida en el mapa.');
  if (description.trim().length < 10 || description.trim().length > 600) throw new Error('Describe el problema usando entre 10 y 600 caracteres.');
  const { error } = await supabase.from('reportes').insert({
    descripcion: description.trim(), lat: coordinate.latitude, lng: coordinate.longitude,
    usuario_id: userId, estado: 'pendiente', volumen, tipo_desecho,
  });
  if (error) {
    if (error.code === '42501') throw new Error('Tu cuenta no tiene permiso para guardar reportes. La administración debe aplicar las políticas de acceso de EcoPillco.');
    if (error.code === 'PGRST204' || error.code === '42P01') throw new Error('La base de datos necesita la migración del Módulo 5 para guardar los reportes con los nuevos campos.');
    throw new Error('No se pudo enviar el reporte. Tus datos siguen aquí para volver a intentarlo.');
  }
}
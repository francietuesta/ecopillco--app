import { supabase } from '@/lib/supabase';
import type { SupportCategory, SupportStatus } from '@/lib/support-requests';

/**
 * Incidentes que los conductores reportan desde la app de campo.
 *
 * La función SQL `ecopillco_driver_incidents` devuelve una vista limitada de
 * `solicitudes_ayuda` (sin contacto ni datos internos) para que los vecinos
 * puedan ver lo que ocurre en la jornada de recolección.
 */
export type DriverIncident = {
  id: string;
  nombre: string;
  categoria: SupportCategory;
  mensaje: string;
  imagenUrl: string;
  latitud: number | null;
  longitud: number | null;
  estado: SupportStatus;
  respuesta: string;
  createdAt: string;
};

function coordinate(value: unknown, limit: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export async function loadDriverIncidents(): Promise<DriverIncident[]> {
  const { data, error } = await supabase.rpc('ecopillco_driver_incidents');
  if (error) throw error;
  return (data || []).map((raw: unknown) => {
    const row = raw as Record<string, unknown>;
    return {
      id: String(row.id || ''),
      nombre: optionalText(row.nombre) || 'Equipo de recolección',
      categoria: (row.categoria || 'otro') as SupportCategory,
      mensaje: optionalText(row.mensaje),
      imagenUrl: optionalText(row.imagen_url),
      latitud: coordinate(row.latitud, 90),
      longitud: coordinate(row.longitud, 180),
      estado: (row.estado || 'pendiente') as SupportStatus,
      respuesta: optionalText(row.respuesta),
      createdAt: String(row.created_at || new Date().toISOString()),
    };
  });
}

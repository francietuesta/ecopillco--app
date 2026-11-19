import type { Coordinate } from '@/lib/georeferencing';
export type Route = { id: string | number; nombre?: string; estado?: string; puntos?: Coordinate[] };
export type Report = { id: string | number; descripcion: string; estado?: string; lat: number; lng: number; usuario_id?: string; created_at?: string; volumen?: string; tipo_desecho?: string; foto_url?: string };
export function routeStatus(status?: string) {
  return ({ en_curso: 'En curso', completada: 'Completada', pendiente: 'Pendiente' } as Record<string, string>)[status || 'pendiente'] || status;
}

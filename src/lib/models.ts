import type { Coordinate } from '@/components/collection-map';
export type Route = { id: string | number; nombre?: string; estado?: string; puntos?: Coordinate[] };
export type Report = { id: string | number; descripcion: string; estado: string; lat: number; lng: number };
export function routeStatus(status?: string) {
  return ({ en_curso: 'En curso', completada: 'Completada', pendiente: 'Pendiente' } as Record<string, string>)[status || 'pendiente'] || status;
}

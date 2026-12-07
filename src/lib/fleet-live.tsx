import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { isCoordinate } from '@/lib/georeferencing';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/**
 * Módulo 1 — Flota en vivo y alertas de geocerca.
 *
 * Este proveedor es la única suscripción de la app a las tablas
 * `posiciones_flota` y `alertas_geocerca`. Cualquier pantalla que necesite la
 * posición real (o simulada) del camión usa `useLiveFleet()`.
 *
 * Cuando llegue el GPS real, el celular o el rastreador solo tienen que escribir
 * en `posiciones_flota`; el tiempo real, la geocerca y las alertas ya quedan
 * funcionando sin cambiar esta capa.
 */

export type LiveFleetPosition = {
  routeId: string;
  conductorId: string | null;
  conductorName: string;
  vehicle: string;
  latitude: number;
  longitude: number;
  status: 'pendiente' | 'en_curso' | 'completada';
  outside: boolean;
  distanceMeters: number | null;
  source: 'simulacion' | 'celular' | 'rastreador';
  updatedAt: string;
};

export type GeofenceAlert = {
  id: string;
  routeId: string;
  vehicle: string;
  conductorName: string;
  latitude: number;
  longitude: number;
  distanceMeters: number | null;
  status: 'abierta' | 'resuelta';
  detectedAt: string;
  lastPositionAt: string | null;
  resolvedAt: string | null;
};

type LiveFleetState = {
  positions: Record<string, LiveFleetPosition>;
  alerts: GeofenceAlert[];
  connected: boolean;
  loading: boolean;
  error: string;
  lastUpdate: string | null;
  refresh: () => Promise<void>;
  resolveAlert: (id: string) => Promise<void>;
};

const LiveFleetContext = createContext<LiveFleetState | null>(null);

const SUPABASE_USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canUseLiveFleet(id?: string | null): id is string {
  return !!id && SUPABASE_USER_ID.test(id);
}

/** Una posición se considera vigente si llegó en el último minuto. */
export const LIVE_POSITION_MAX_AGE_MS = 60_000;

export function isLivePositionFresh(position: LiveFleetPosition, now = Date.now()): boolean {
  const updated = new Date(position.updatedAt).getTime();
  return Number.isFinite(updated) && now - updated <= LIVE_POSITION_MAX_AGE_MS;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function numberOrNull(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizePosition(row: Record<string, unknown>): LiveFleetPosition | null {
  const routeId = text(row.ruta_id).trim();
  const latitude = Number(row.latitud);
  const longitude = Number(row.longitud);
  if (!routeId || !isCoordinate({ latitude, longitude })) return null;

  const status = row.estado === 'pendiente' || row.estado === 'completada'
    ? row.estado
    : 'en_curso';
  const source = row.fuente === 'celular' || row.fuente === 'rastreador'
    ? row.fuente
    : 'simulacion';

  return {
    routeId,
    conductorId: typeof row.conductor_id === 'string' ? row.conductor_id : null,
    conductorName: text(row.conductor_nombre),
    vehicle: text(row.vehiculo),
    latitude,
    longitude,
    status,
    // La simulación nunca debe marcar una unidad como fuera de geocerca.
    outside: source === 'simulacion' ? false : row.fuera_geocerca === true,
    distanceMeters: numberOrNull(row.distancia_ruta_m),
    source,
    updatedAt: text(row.actualizado_en, new Date().toISOString()),
  };
}

function normalizeAlert(row: Record<string, unknown>): GeofenceAlert {
  return {
    id: text(row.id),
    routeId: text(row.ruta_id),
    vehicle: text(row.vehiculo),
    conductorName: text(row.conductor_nombre),
    latitude: Number(row.latitud) || 0,
    longitude: Number(row.longitud) || 0,
    distanceMeters: numberOrNull(row.distancia_ruta_m),
    status: row.estado === 'resuelta' ? 'resuelta' : 'abierta',
    detectedAt: text(row.detectada_en, new Date().toISOString()),
    lastPositionAt: typeof row.ultima_posicion_en === 'string' ? row.ultima_posicion_en : null,
    resolvedAt: typeof row.resuelta_en === 'string' ? row.resuelta_en : null,
  };
}

/** La simulación no debe mostrarse como una alerta operativa real. */
function isOperationalAlert(alert: GeofenceAlert): boolean {
  return alert.status === 'abierta'
    && !/simulaci/i.test(alert.conductorName)
    && !/^EP-/i.test(alert.vehicle);
}

async function fetchLivePositions(): Promise<LiveFleetPosition[]> {
  const { data, error } = await supabase
    .from('posiciones_flota')
    .select('*')
    .order('actualizado_en', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? [])
    .map((row) => normalizePosition(row as Record<string, unknown>))
    .filter((item): item is LiveFleetPosition => item !== null);
}

async function fetchOpenAlerts(): Promise<GeofenceAlert[]> {
  const { data, error } = await supabase
    .from('alertas_geocerca')
    .select('*')
    .eq('estado', 'abierta')
    .order('detectada_en', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? [])
    .map((row) => normalizeAlert(row as Record<string, unknown>))
    .filter((item) => !!item.id && isOperationalAlert(item));
}

export function LiveFleetProvider({ children }: PropsWithChildren) {
  const { profile } = useSession();
  const [positions, setPositions] = useState<Record<string, LiveFleetPosition>>({});
  const [alerts, setAlerts] = useState<GeofenceAlert[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    if (!canUseLiveFleet(profile?.id) || !mounted.current) return;
    setLoading(true);
    setError('');
    try {
      const [positionRows, alertRows] = await Promise.all([
        fetchLivePositions(),
        fetchOpenAlerts(),
      ]);
      if (!mounted.current) return;
      setPositions(Object.fromEntries(positionRows.map((item) => [item.routeId, item])));
      setAlerts(alertRows);
      setLastUpdate(new Date().toISOString());
    } catch {
      if (mounted.current) {
        setError('No pudimos leer la flota en vivo. Verifica la migración 202611290002 y que la sesión sea de Supabase (no la demo local).');
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    const userId = profile?.id;
    if (!canUseLiveFleet(userId)) return;
    mounted.current = true;
    // Se difiere para no encadenar renders dentro del cuerpo del efecto.
    const initialLoad = setTimeout(() => { void refresh(); }, 0);

    const channel = supabase.channel(`ecopillco-fleet-${userId}`);
    channel
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'posiciones_flota',
      }, (payload) => {
        const row = (payload.new ?? {}) as Record<string, unknown>;
        const next = normalizePosition(row);
        if (!next) return;
        setPositions((current) => ({ ...current, [next.routeId]: next }));
        setLastUpdate(new Date().toISOString());
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'alertas_geocerca',
      }, (payload) => {
        const row = (payload.new ?? {}) as Record<string, unknown>;
        if (!row.id) return;
        const next = normalizeAlert(row);
        setAlerts((current) => {
          const rest = current.filter((item) => item.id !== next.id);
          if (!isOperationalAlert(next)) return rest;
          return [next, ...rest].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
        });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setConnected(true);
          setError('');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnected(false);
        }
      });

    // Respaldo por si Realtime no está habilitado en el proyecto: cada 30 s se
    // vuelve a consultar la última posición. La UI no se queda congelada.
    const poll = setInterval(() => { void refresh(); }, 30_000);

    return () => {
      mounted.current = false;
      clearTimeout(initialLoad);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [profile?.id, refresh]);

  const resolveAlert = useCallback(async (id: string) => {
    const { error: updateError } = await supabase
      .from('alertas_geocerca')
      .update({ estado: 'resuelta', resuelta_en: new Date().toISOString() })
      .eq('id', id);
    if (updateError) throw updateError;
    setAlerts((current) => current.filter((item) => item.id !== id));
  }, []);

  const value = useMemo<LiveFleetState>(() => ({
    positions,
    alerts,
    connected,
    loading,
    error,
    lastUpdate,
    refresh,
    resolveAlert,
  }), [positions, alerts, connected, loading, error, lastUpdate, refresh, resolveAlert]);

  return <LiveFleetContext.Provider value={value}>{children}</LiveFleetContext.Provider>;
}

export function useLiveFleet(): LiveFleetState {
  const value = useContext(LiveFleetContext);
  if (!value) throw new Error('LiveFleetProvider is required');
  return value;
}

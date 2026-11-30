import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/**
 * GPS real del celular del conductor (Pieza 1 del Módulo 1).
 *
 * Mientras está activo, lee la ubicación del teléfono cada 5–10 segundos y la
 * publica en `posiciones_flota` con `fuente = 'celular'`. El panel, el mapa
 * ciudadano, la geocerca y las alertas ya funcionan con esa fila.
 *
 * Es una lectura en primer plano: si el sistema operativo suspende la app, el
 * envío se detiene. Para operación continua sin el celular hace falta el
 * rastreador del vehículo.
 */

type LastFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speedKmh: number | null;
  heading: number | null;
  timestamp: number;
};

type DriverGpsState = {
  active: boolean;
  starting: boolean;
  lastFix: LastFix | null;
  error: string;
  start: (routeId: string) => Promise<void>;
  stop: () => void;
};

const DriverGpsContext = createContext<DriverGpsState | null>(null);

export function DriverGpsProvider({ children }: PropsWithChildren) {
  const { profile } = useSession();
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [lastFix, setLastFix] = useState<LastFix | null>(null);
  const [error, setError] = useState('');
  const subscription = useRef<Location.LocationSubscription | null>(null);
  const mounted = useRef(true);

  const stop = useCallback(() => {
    subscription.current?.remove();
    subscription.current = null;
    setActive(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      subscription.current?.remove();
      subscription.current = null;
    };
  }, []);

  const publish = useCallback(async (routeId: string, location: Location.LocationObject) => {
    if (!profile || profile.role !== 'conductor') return;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profile.id)) return;

    const { coords, timestamp } = location;
    const speedKmh = typeof coords.speed === 'number' && Number.isFinite(coords.speed)
      ? Math.max(0, coords.speed * 3.6)
      : null;
    const heading = typeof coords.heading === 'number' && coords.heading >= 0 && coords.heading <= 360
      ? coords.heading
      : null;

    const row = {
      ruta_id: routeId,
      conductor_id: profile.id,
      conductor_nombre: profile.name,
      vehiculo: 'Celular del conductor',
      latitud: coords.latitude,
      longitud: coords.longitude,
      estado: 'en_curso',
      fuente: 'celular',
      precision_m: typeof coords.accuracy === 'number' ? coords.accuracy : null,
      velocidad_kmh: speedKmh,
      rumbo: heading,
      actualizado_en: new Date().toISOString(),
      reportado_en: new Date(timestamp || Date.now()).toISOString(),
    };

    try {
      const { error: upsertError } = await supabase
        .from('posiciones_flota')
        .upsert(row, { onConflict: 'ruta_id' });
      if (!mounted.current) return;
      if (upsertError) {
        setError('El GPS está activo, pero no pudimos enviar la posición. Revisa la conexión y la migración 202611290004.');
        return;
      }
      setError('');
      setLastFix({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: typeof coords.accuracy === 'number' ? coords.accuracy : null,
        speedKmh,
        heading,
        timestamp: timestamp || Date.now(),
      });
    } catch {
      if (mounted.current) setError('El GPS está activo, pero no pudimos enviar la posición. Revisa la conexión.');
    }
  }, [profile]);

  const start = useCallback(async (routeId: string) => {
    if (starting || subscription.current) return;
    if (!profile || profile.role !== 'conductor') {
      setError('Solo una cuenta de conductor puede activar el GPS del celular.');
      return;
    }
    setStarting(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Permite el acceso a tu ubicación para enviar la posición real del camión.');
      }
      const services = await Location.hasServicesEnabledAsync();
      if (!services) {
        throw new Error('Activa la ubicación del teléfono y vuelve a intentarlo.');
      }

      subscription.current = await Location.watchPositionAsync({
        accuracy: Location.Accuracy.High,
        timeInterval: 5_000,
        distanceInterval: 5,
      }, (location) => { void publish(routeId, location); });

      if (!mounted.current) {
        subscription.current.remove();
        subscription.current = null;
        return;
      }
      setActive(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos iniciar el GPS del celular.');
      subscription.current?.remove();
      subscription.current = null;
      setActive(false);
    } finally {
      if (mounted.current) setStarting(false);
    }
  }, [profile, publish, starting]);

  return <DriverGpsContext.Provider value={{ active, starting, lastFix, error, start, stop }}>
    {children}
  </DriverGpsContext.Provider>;
}

export function useDriverGps(): DriverGpsState {
  const value = useContext(DriverGpsContext);
  if (!value) throw new Error('DriverGpsProvider is required');
  return value;
}

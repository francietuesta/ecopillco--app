import { createContext, useCallback, type PropsWithChildren, useContext, useEffect, useRef, useState } from 'react';
import { useSession } from '@/lib/session';
import { advanceFleet, assignedDemoRoute, DEMO_ROUTES, initialFleet, vehiclePosition, type SimulatedVehicle } from '@/lib/georeferencing';
import { supabase } from '@/lib/supabase';
import { FLEET_LIVE_ENABLED } from '@/lib/alert-mode';
import { useDriverGps } from '@/lib/driver-gps';

type Simulation = {
  fleet: SimulatedVehicle[]; assignedRouteId: string;
  /** Sube cuando el trazo de una ruta cambia para que los mapas se repinten. */
  routesVersion: number; refreshRoutes: () => void;
  setAssignedRoute: (routeId: string) => void;
  startAssigned: () => void; finishAssigned: () => void; toggleDeviation: () => void; resetDemo: () => void;
};
const SimulationContext = createContext<Simulation | null>(null);

/** Session-local test fleet shared by all screens. Publishes positions only for ETA alerts. */
export function SimulationProvider({ children }: PropsWithChildren) {
  const { profile } = useSession();
  const gps = useDriverGps();
  const [assignedRouteId, setAssignedRouteId] = useState(() => assignedDemoRoute(profile?.id || '').id);
  const [routesVersion, setRoutesVersion] = useState(0);
  const refreshRoutes = useCallback(() => setRoutesVersion((value) => value + 1), []);
  const driver = profile?.role === 'conductor';
  const [fleet, setFleet] = useState(() => initialFleet(driver ? assignedRouteId : undefined));
  const running = !!profile && fleet.some((v) => v.status === 'en_curso');
  const fleetRef = useRef(fleet);
  useEffect(() => { fleetRef.current = fleet; }, [fleet]);
  /** Rutas donde ya se vio una posición real del celular: la simulación no las pisa. */
  const realGpsRoutesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!running) return;
    let previous = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      // Avoid jumping across the whole route after a sleeping/backgrounded tab.
      const delta = Math.min(2, (now - previous) / 1000);
      previous = now;
      setFleet((current) => advanceFleet(current, delta));
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  // El panel municipal y el celular del conductor publican la posición de los
  // camiones en Supabase. El backend la usa para el mapa en vivo, la geocerca
  // automática y la ETA de los avisos. Cuando llegue el GPS real solo cambia la
  // fuente de esta posición; el resto del flujo ya queda funcionando.
  useEffect(() => {
    if (!FLEET_LIVE_ENABLED) return;
    if (!profile || (profile.role !== 'conductor' && profile.role !== 'administrativo')) return;
    // La sesión local de demostración no tiene un UUID de Supabase y no puede
    // escribir en `posiciones_flota`; se omite sin romper la simulación.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profile.id)) return;
    // Con el GPS del celular activo, la posición real manda y la simulación no
    // debe sobrescribirla.
    if (profile.role === 'conductor' && gps.active) return;
    let active = true;
    const publish = async () => {
      // Si un conductor ya está enviando su GPS real, la simulación del panel
      // no debe sobrescribir esa ruta.
      if (profile.role !== 'conductor') {
        try {
          const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
          const { data } = await supabase
            .from('posiciones_flota')
            .select('ruta_id')
            .eq('fuente', 'celular')
            .gte('actualizado_en', since);
          for (const row of data ?? []) {
            const routeId = (row as { ruta_id?: string }).ruta_id;
            if (routeId) realGpsRoutesRef.current.add(routeId);
          }
        } catch {
          // Sin red o sin permisos: se mantiene la simulación como respaldo.
        }
      }
      // El conductor solo publica su propia ruta. El panel publica todas las
      // unidades de demostración para que el mapa tenga flota mientras no hay
      // GPS real.
      const vehicles = profile.role === 'conductor'
        ? fleetRef.current.filter((vehicle) => vehicle.routeId === assignedRouteId)
        : fleetRef.current.filter((vehicle) => !realGpsRoutesRef.current.has(vehicle.routeId));
      const rows = vehicles
        .map((vehicle) => {
          const route = DEMO_ROUTES.find((item) => item.id === vehicle.routeId);
          if (!route) return null;
          const point = vehiclePosition(vehicle);
          return {
            ruta_id: vehicle.routeId,
            conductor_id: profile.id,
            conductor_nombre: profile.role === 'conductor' ? profile.name : `${profile.name} · simulación`,
            vehiculo: route.truck,
            latitud: point.latitude,
            longitud: point.longitude,
            estado: vehicle.status,
            fuente: 'simulacion',
            actualizado_en: new Date().toISOString(),
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);
      if (!rows.length) return;
      try {
        await supabase.from('posiciones_flota').upsert(rows, { onConflict: 'ruta_id' });
      } catch {
        // La simulación es local: si la tabla o la red no están disponibles, sigue.
      }
    };
    void publish();
    const interval = setInterval(() => { if (active) void publish(); }, 5_000);
    return () => { active = false; clearInterval(interval); };
  }, [profile, assignedRouteId, gps.active]);

  const setAssignedRoute = (routeId: string) => {
    if (!DEMO_ROUTES.some((route) => route.id === routeId)) return;
    setAssignedRouteId(routeId);
    // A newly linked route always starts from the beginning of the assignment.
    setFleet((all) => all.map((vehicle) => vehicle.routeId === routeId
      ? { ...vehicle, meters: 0, status: 'pendiente', deviating: false }
      : vehicle));
  };
  const startAssigned = () => {
    if (!driver) return;
    setFleet((all) => all.map((v) => v.routeId === assignedRouteId && v.status !== 'en_curso'
      ? { ...v, meters: 0, status: 'en_curso', deviating: false } : v));
  };
  const finishAssigned = () => {
    if (!driver) return;
    setFleet((all) => all.map((v) => v.routeId === assignedRouteId && v.status === 'en_curso'
      ? { ...v, status: 'completada', deviating: false } : v));
  };
  const toggleDeviation = () => {
    if (!driver && profile?.role !== 'administrativo') return;
    const target = driver ? assignedRouteId : initialFleet()[0].routeId;
    setFleet((all) => all.map((v) => v.routeId === target && v.status === 'en_curso'
      ? { ...v, deviating: !v.deviating } : v));
  };
  const resetDemo = () => { if (profile && !driver) setFleet(initialFleet()); };
  return <SimulationContext.Provider value={{ fleet, assignedRouteId, routesVersion, refreshRoutes, setAssignedRoute, startAssigned, finishAssigned, toggleDeviation, resetDemo }}>{children}</SimulationContext.Provider>;
}

export function useSimulation() {
  const value = useContext(SimulationContext);
  if (!value) throw new Error('SimulationProvider is required');
  return value;
}

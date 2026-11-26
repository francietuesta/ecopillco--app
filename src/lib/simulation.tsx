import { createContext, useCallback, type PropsWithChildren, useContext, useEffect, useRef, useState } from 'react';
import { useSession } from '@/lib/session';
import { advanceFleet, assignedDemoRoute, DEMO_ROUTES, initialFleet, positionAlongRoute, type SimulatedVehicle } from '@/lib/georeferencing';
import { supabase } from '@/lib/supabase';
import { TRUCK_ALERT_MODE } from '@/lib/alert-mode';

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
  const [assignedRouteId, setAssignedRouteId] = useState(() => assignedDemoRoute(profile?.id || '').id);
  const [routesVersion, setRoutesVersion] = useState(0);
  const refreshRoutes = useCallback(() => setRoutesVersion((value) => value + 1), []);
  const driver = profile?.role === 'conductor';
  const [fleet, setFleet] = useState(() => initialFleet(driver ? assignedRouteId : undefined));
  const running = !!profile && fleet.some((v) => v.status === 'en_curso');
  const fleetRef = useRef(fleet);
  useEffect(() => { fleetRef.current = fleet; }, [fleet]);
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
  // camiones en Supabase. El servidor la usa para avisar a los vecinos cuando
  // falta una ETA de 5 minutos; así la push llega con la app del vecino cerrada.
  useEffect(() => {
    if (TRUCK_ALERT_MODE !== 'remote') return;
    if (!profile || (profile.role !== 'conductor' && profile.role !== 'administrativo')) return;
    let active = true;
    const publish = async () => {
      const rows = fleetRef.current
        .filter((vehicle) => vehicle.status === 'en_curso')
        .map((vehicle) => {
          const route = DEMO_ROUTES.find((item) => item.id === vehicle.routeId);
          if (!route) return null;
          const point = positionAlongRoute(route.points, vehicle.meters);
          return {
            ruta_id: vehicle.routeId,
            conductor_id: profile.id,
            conductor_nombre: profile.role === 'conductor' ? profile.name : `${profile.name} · simulación`,
            vehiculo: route.truck,
            latitud: point.latitude,
            longitud: point.longitude,
            estado: vehicle.status,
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
    const interval = setInterval(() => { if (active) void publish(); }, 10_000);
    return () => { active = false; clearInterval(interval); };
  }, [profile]);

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

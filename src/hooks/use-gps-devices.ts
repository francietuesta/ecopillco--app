import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadAssignments, type RouteAssignment } from '@/lib/route-assignments';
import {
  changeGpsDeviceRoute, deviceRouteOptions, loadGpsDevices,
  type GpsDevice, type GpsDeviceSource, type GpsRouteOption,
} from '@/lib/gps-devices';

/**
 * Estado compartido de rastreadores GPS y opciones de ruta. Se usa en
 * Programación (gestión de placas) y en Monitoreo (dashboard y mapa completo).
 */
export function useGpsDevices(assignmentsOverride?: RouteAssignment[]) {
  const [devices, setDevices] = useState<GpsDevice[]>([]);
  const [loadedAssignments, setLoadedAssignments] = useState<RouteAssignment[]>([]);
  const [source, setSource] = useState<GpsDeviceSource>('demo');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);

  const assignments = assignmentsOverride ?? loadedAssignments;

  useEffect(() => {
    let active = true;
    void Promise.all([loadGpsDevices(), loadAssignments()])
      .then(([deviceResult, assignmentResult]) => {
        if (!active) return;
        setDevices(deviceResult.devices);
        setSource(deviceResult.source);
        setLoadedAssignments(assignmentResult.assignments);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);

  const refresh = useCallback(() => {
    setLoading(true);
    setError('');
    setNotice('');
    setVersion((value) => value + 1);
  }, []);

  const routes = useMemo<GpsRouteOption[]>(
    () => deviceRouteOptions(assignments, devices),
    [assignments, devices],
  );

  const changeRoute = useCallback(async (deviceId: string, routeId: string | null) => {
    if (busyId) return;
    setBusyId(deviceId);
    setError('');
    setNotice('');
    try {
      const result = await changeGpsDeviceRoute(deviceId, routeId, devices);
      setDevices(result.devices);
      setSource(result.synced ? 'supabase' : 'local');
      const routeLabel = routeId ? routes.find((route) => route.id === routeId)?.label ?? routeId : 'sin ruta';
      const plate = result.device.plate || result.device.imei;
      const released = result.released.length
        ? ` Se liberó la ruta de ${result.released.map((item) => item.plate || item.imei).join(', ')}.`
        : '';
      setNotice(`${plate} ahora hace ${routeLabel}.${released}`);
    } catch {
      setError('No se pudo cambiar la ruta del rastreador. Inténtalo otra vez.');
    } finally {
      setBusyId(null);
    }
  }, [busyId, devices, routes]);

  return {
    devices, assignments, routes, source, loading, busyId, error, notice,
    refresh, changeRoute,
  };
}

export type UseGpsDevicesResult = ReturnType<typeof useGpsDevices>;

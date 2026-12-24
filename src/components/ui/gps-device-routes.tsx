import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { SelectField } from '@/components/ui/select-field';
import { UI } from '@/constants/theme';
import { useGpsDevices, type UseGpsDevicesResult } from '@/hooks/use-gps-devices';
import type { GpsDevice } from '@/lib/gps-devices';
import type { RouteAssignment } from '@/lib/route-assignments';

type RouteLabel = { id: string | null; text: string };

function labelFor(labels: RouteLabel[], routeId: string | null): string {
  return labels.find((label) => (label.id ?? null) === (routeId ?? null))?.text ?? 'Sin ruta';
}

/** Tarjeta de una placa con un menú desplegable y botón Guardar. */
function DeviceRouteCard({ device, labels, busy, onSave }: {
  device: GpsDevice;
  labels: RouteLabel[];
  busy: boolean;
  onSave: (routeId: string | null) => void;
}) {
  const currentText = labelFor(labels, device.routeId);
  const [draft, setDraft] = useState(currentText);
  const selectedId = labels.find((label) => label.text === draft)?.id ?? null;
  const dirty = (selectedId ?? null) !== (device.routeId ?? null);

  return <Card style={styles.deviceCard}>
    <View style={styles.deviceHead}>
      <View style={styles.deviceIcon}><Text style={styles.deviceEmoji}>🛰️</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="subtitle" style={styles.plate} numberOfLines={1}>{device.plate || 'Sin placa'}</Text>
        <Text type="small" themeColor="textSecondary">IMEI {device.imei}</Text>
      </View>
      <Badge tone={device.active ? 'green' : 'gray'} dot>{device.active ? 'Activo' : 'Inactivo'}</Badge>
    </View>

    <View style={styles.currentRow}>
      <Text type="small" themeColor="textSecondary">Ruta actual:</Text>
      <Badge tone={device.routeId ? 'blue' : 'gray'}>{currentText}</Badge>
    </View>

    <SelectField label="Cambiar ruta de esta placa" icon="🛣️"
      value={draft} options={labels.map((label) => label.text)}
      onChange={setDraft} disabled={busy} />

    <AppButton compact title={busy ? 'Guardando…' : 'Guardar cambio'}
      loading={busy} disabled={busy || !dirty} onPress={() => onSave(selectedId)} />
  </Card>;
}

/** Sección reutilizable para ver y cambiar la ruta de cada placa. */
export function GpsDeviceRoutesView({ gps, showHeader = true }: {
  gps: UseGpsDevicesResult;
  showHeader?: boolean;
}) {
  const labels = useMemo<RouteLabel[]>(() => {
    const counts = new Map<string, number>();
    for (const route of gps.routes) counts.set(route.label, (counts.get(route.label) ?? 0) + 1);
    const list: RouteLabel[] = [{ id: null, text: 'Sin ruta' }];
    for (const route of gps.routes) {
      list.push({
        id: route.id,
        text: (counts.get(route.label) ?? 0) > 1 ? `${route.label} · ${route.id}` : route.label,
      });
    }
    return list;
  }, [gps.routes]);

  return <View style={styles.wrap}>
    {showHeader ? <SectionTitle
      action={<Badge tone={gps.source === 'supabase' ? 'green' : 'gray'} dot>{gps.devices.length} rastreador(es)</Badge>}>
      Rastreadores GPS · ruta por placa
    </SectionTitle> : null}

    {gps.notice ? <Notice success>{gps.notice}</Notice> : null}
    {gps.error ? <Notice error>{gps.error}</Notice> : null}
    {gps.source !== 'supabase' && !gps.loading ? <Notice>
      Los cambios se guardan en este dispositivo. Para aplicarlos en Supabase, inicia sesión con una cuenta administrativa real y aplica la migración de dispositivos GPS.
    </Notice> : null}

    {gps.loading ? <ActivityIndicator color={UI.primary} /> : gps.devices.length ? gps.devices.map((device) => (
      <DeviceRouteCard key={`${device.id}:${device.routeId ?? 'none'}`} device={device} labels={labels}
        busy={gps.busyId === device.id}
        onSave={(routeId) => void gps.changeRoute(device.id, routeId)} />
    )) : <EmptyState icon="🛰️" title="Sin rastreadores registrados"
      description="Registra los IMEI y placas en la tabla dispositivos_gps para poder asignar su ruta." />}

    {!gps.loading ? <AppButton compact variant="secondary" title="Actualizar rastreadores"
      disabled={!!gps.busyId} onPress={() => void gps.refresh()} /> : null}
  </View>;
}

/** Versión con carga propia para pantallas que no comparten el estado. */
export function GpsDeviceRoutes({ assignments, showHeader = true }: {
  assignments?: RouteAssignment[];
  showHeader?: boolean;
}) {
  const gps = useGpsDevices(assignments);
  return <GpsDeviceRoutesView gps={gps} showHeader={showHeader} />;
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  deviceCard: { gap: 10, borderLeftWidth: 4, borderLeftColor: UI.primary },
  deviceHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deviceIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  deviceEmoji: { fontSize: 20, lineHeight: 26 },
  plate: { fontSize: 16, lineHeight: 22 },
  currentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});

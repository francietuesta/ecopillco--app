import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES } from '@/lib/georeferencing';
import { useLiveFleet } from '@/lib/fleet-live';

/** Nombre de la ruta sin prefijos de unidad de demostración. */
function routeLabel(routeId: string): string {
  return DEMO_ROUTES.find((route) => route.id === routeId)?.name || routeId;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

/**
 * Panel operativo de alertas del Módulo 1. La alerta la crea el backend cuando
 * la posición del camión sale de la geocerca; aquí solo se muestra, se
 * actualiza y se marca como atendida.
 */
export function GeofenceAlerts() {
  const { alerts, connected, error, loading, refresh, resolveAlert } = useLiveFleet();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const resolve = async (id: string) => {
    setBusy(id);
    setActionError('');
    try {
      await resolveAlert(id);
    } catch {
      setActionError('No se pudo marcar la alerta como atendida. Verifica que tu cuenta tenga rol administrativo.');
    } finally {
      setBusy(null);
    }
  };

  return <View style={styles.root}>
    <View style={styles.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">Alertas de geocerca</Text>
        <Text type="small" themeColor="textSecondary">
          El servidor compara cada posición con el corredor de la ruta y abre una alerta automática cuando el camión se desvía.
        </Text>
      </View>
      <Badge tone={alerts.length ? 'red' : connected ? 'green' : 'gray'} dot>
        {alerts.length ? `${alerts.length} abierta(s)` : connected ? 'Sin desvíos' : 'Sin conexión'}
      </Badge>
    </View>

    {error ? <Notice>{error}</Notice> : null}
    {actionError ? <Notice error>{actionError}</Notice> : null}

    {!alerts.length ? <Card style={styles.empty}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: UI.tint }]}>
          <Text style={[styles.iconText, { color: UI.primaryDark }]}>V</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="smallBold">{loading ? 'Consultando la flota…' : 'No hay desvíos detectados'}</Text>
          <Text type="small" themeColor="textSecondary">
            Si un camión sale de la geocerca de su ruta, la alerta aparece aquí sin recargar la página.
          </Text>
        </View>
      </View>
      <AppButton compact variant="outline" title="Actualizar alertas" loading={loading} onPress={() => void refresh()} />
    </Card> : alerts.map((alert) => <Card key={alert.id} style={styles.alert}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Text style={styles.iconText}>!</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="smallBold">{routeLabel(alert.routeId)} fuera de la ruta</Text>
          <Text type="small" themeColor="textSecondary">
            {alert.conductorName || 'Conductor'} · {formatDate(alert.detectedAt)}
          </Text>
        </View>
        <Badge tone="red" dot>Abierta</Badge>
      </View>

      <View style={styles.meta}>
        <Text type="small" themeColor="textSecondary">Ruta: {routeLabel(alert.routeId)}</Text>
        {alert.vehicle && !/^EP-/i.test(alert.vehicle)
          ? <Text type="small" themeColor="textSecondary">Unidad: {alert.vehicle}</Text>
          : null}
        {alert.distanceMeters !== null
          ? <Text type="small" themeColor="textSecondary">Desvío: {Math.round(alert.distanceMeters)} m</Text>
          : null}
        <Text type="small" themeColor="textSecondary">
          Posición: {alert.latitude.toFixed(5)}, {alert.longitude.toFixed(5)}
        </Text>
      </View>

      <View style={styles.actions}>
        <AppButton compact variant="secondary" title="Actualizar" disabled={!!busy} onPress={() => void refresh()} />
        <AppButton compact title="Marcar atendida" loading={busy === alert.id} onPress={() => void resolve(alert.id)} />
      </View>
    </Card>)}
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  empty: { gap: 10 },
  alert: { gap: 10, borderLeftWidth: 4, borderLeftColor: UI.danger },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: {
    width: 42, height: 42, borderRadius: 14, backgroundColor: UI.dangerTint,
    alignItems: 'center', justifyContent: 'center',
  },
  iconText: { color: UI.danger, fontSize: 20, lineHeight: 26, fontWeight: '800' },
  meta: { gap: 3, backgroundColor: UI.input, borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { CollectionMap } from '@/components/collection-map';
import { GeofenceDrawPanel } from '@/components/geofence-draw-panel';
import { AppButton, Badge, Card, EmptyState, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES, type Coordinate } from '@/lib/georeferencing';
import { demoGeofences, loadGeofences, resetGeofenceToCorridor, savePolygonGeofence, type RouteGeofence } from '@/lib/geofences';
import { loadAssignments, type RouteAssignment } from '@/lib/route-assignments';

export function GeofenceManager() {
  const [geofences, setGeofences] = useState<RouteGeofence[]>([]);
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingRoute, setEditingRoute] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([loadGeofences(), loadAssignments()])
      .then(([rows, assignmentResult]) => {
        if (!active) return;
        setGeofences(rows);
        setAssignments(assignmentResult.assignments);
      })
      .catch(() => {
        if (!active) return;
        setGeofences(demoGeofences());
        setError('No pudimos cargar las geocercas. Se muestran las de referencia.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const geofenceFor = (routeId: string) => geofences.find((item) => item.routeId === routeId);
  const lineFor = (routeId: string): Coordinate[] => {
    const assignment = assignments.find((item) => item.routeId === routeId && item.geometry.length > 1);
    if (assignment) return assignment.geometry;
    return DEMO_ROUTES.find((item) => item.id === routeId)?.points ?? [];
  };

  const savePolygon = async (routeId: string, points: Coordinate[]) => {
    setSaving(true); setError(''); setNotice('');
    try {
      const route = DEMO_ROUTES.find((item) => item.id === routeId);
      const result = await savePolygonGeofence({
        routeId,
        nombre: route?.name ?? routeId,
        points,
        current: geofences,
      });
      setGeofences((current) => [result.geofence, ...current.filter((item) => item.routeId !== routeId)]);
      setEditingRoute(null);
      setNotice(result.synced
        ? `Geocerca de ${route?.name ?? routeId} guardada en Supabase.`
        : `Geocerca de ${route?.name ?? routeId} guardada en este dispositivo. Aplica la migración 202611290003 para compartirla.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar la geocerca.');
    } finally {
      setSaving(false);
    }
  };

  const applyCorridor = async (routeId: string) => {
    const line = lineFor(routeId);
    if (line.length < 2) { setError('La ruta todavía no tiene un trazo para usar como corredor.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const route = DEMO_ROUTES.find((item) => item.id === routeId);
      const result = await resetGeofenceToCorridor({
        routeId,
        nombre: route?.name ?? routeId,
        line,
        current: geofences,
      });
      setGeofences((current) => [result.geofence, ...current.filter((item) => item.routeId !== routeId)]);
      setNotice(result.synced
        ? `Geocerca de ${route?.name ?? routeId} restablecida como corredor de la ruta.`
        : 'Geocerca restablecida en este dispositivo.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos restablecer la geocerca.');
    } finally {
      setSaving(false);
    }
  };

  const polygons = geofences.filter((item) => item.polygon.length >= 3).length;
  const editing = editingRoute
    ? DEMO_ROUTES.find((item) => item.id === editingRoute)
    : null;
  const editingGeofence = editingRoute ? geofenceFor(editingRoute) : null;

  if (editingRoute && editing) {
    return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setEditingRoute(null)}>
      <SafeAreaView style={{ flex: 1 }}>
        <GeofenceDrawPanel
          initial={editingGeofence?.polygon.length ? editingGeofence.polygon : []}
          color={editing.color}
          onCancel={() => setEditingRoute(null)}
          onDone={(points) => { if (!saving) void savePolygon(editingRoute, points); }}
        />
      </SafeAreaView>
    </Modal>;
  }

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <Badge tone="green" dot>Módulo 1 · control de rutas</Badge>
        <Text type="subtitle">Geocercas de las seis rutas</Text>
        <Text type="small" themeColor="textSecondary">
          El backend evalúa cada posición contra el polígono. Si el camión sale, se crea una alerta automática.
        </Text>
      </View>
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}
    <Notice>
      Una geocerca puede ser un polígono dibujado o un corredor de 120 m alrededor del trazo. El polígono tiene prioridad cuando existe.
    </Notice>

    <View style={styles.stats}>
      <Stat value={geofences.length} label="rutas con geocerca" icon="🧭" />
      <Stat value={polygons} label="con polígono dibujado" icon="🔷" />
      <Stat value={geofences.length - polygons} label="con corredor" icon="🛣" />
    </View>

    <SectionTitle action={<Badge tone="gray">{geofences.length} ruta(s)</Badge>}>Configuración por ruta</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} /> : geofences.length ? geofences.map((geofence) => {
      const route = DEMO_ROUTES.find((item) => item.id === geofence.routeId)
        ?? DEMO_ROUTES.find((item) => item.name === geofence.nombre);
      if (!route) return null;
      const isPolygon = geofence.polygon.length >= 3;
      const previewPolygon = isPolygon ? geofence.polygon : route.geofence;
      return <Card key={geofence.routeId} style={[styles.card, { borderLeftColor: route.color }]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: `${route.color}16` }]}>
            <Text style={styles.emoji}>{isPolygon ? '🔷' : '🛣'}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text type="smallBold">{geofence.nombre} · {route.name}</Text>
            <Text type="small" themeColor="textSecondary" numberOfLines={1}>{route.sector}</Text>
          </View>
          <Badge tone={isPolygon ? 'green' : 'blue'} dot>{isPolygon ? 'Polígono' : 'Corredor 120 m'}</Badge>
        </View>

        <View style={styles.preview}>
          <CollectionMap routes={[{ ...route, geofence: previewPolygon }]} height={190}
            showGeofence
            viewportKey={`geocerca-${geofence.routeId}-${geofence.updatedAt}`} />
        </View>

        <View style={styles.meta}>
          <Text type="small" themeColor="textSecondary">
            {isPolygon ? `${geofence.polygon.length} vértices` : `${geofence.line.length || lineFor(geofence.routeId).length} puntos de corredor`}
          </Text>
          <Text type="small" themeColor="textSecondary">Búfer: {geofence.bufferM} m</Text>
        </View>

        <View style={styles.actions}>
          <AppButton compact title={isPolygon ? 'Editar polígono' : 'Dibujar polígono'} disabled={saving}
            onPress={() => setEditingRoute(geofence.routeId)} />
          <AppButton compact variant="secondary" title="Usar corredor de la ruta" disabled={saving}
            onPress={() => void applyCorridor(geofence.routeId)} />
        </View>
      </Card>;
    }) : <EmptyState icon="🧭" title="Sin geocercas" description="Dibuja el primer polígono para una ruta." />}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 10, borderLeftWidth: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 21, lineHeight: 27 },
  preview: { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  meta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

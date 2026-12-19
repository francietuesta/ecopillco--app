import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Notice, ProgressBar, SectionTitle } from '@/components/ui/app-ui';
import { ConductorMenu } from '@/components/ui/conductor-menu';
import { FleetMap } from '@/components/fleet-map';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES, routeLength, vehicleOutside, vehiclePosition } from '@/lib/georeferencing';
import { useSimulation, useSimulationControls } from '@/lib/simulation';
import { fetchReports } from '@/lib/reports';

/**
 * Mapa del conductor: muestra solo el sector y el camión de su ruta asignada,
 * junto con los reportes vecinales de la zona.
 */
export default function CollectorMapScreen() {
  const { assignedRouteId } = useSimulationControls();
  const { data: reports, error, refresh } = useRemoteData(fetchReports, []);
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;

  return <AppScreen title="Mapa de mi ruta" subtitle="EcoPillco · Conductor" action={<ConductorMenu active="Mapa" />}>
    <CollectorMapRouteCard />

    <SectionTitle>Ruta en el mapa</SectionTitle>
    {error ? <Notice error>No pudimos cargar los reportes de la comunidad. Intenta actualizar el mapa.</Notice> : null}
    <FleetMap routeId={route.id} reports={reports} />
    <AppButton title="Ver mapa en pantalla completa" icon="⛶"
      onPress={() => router.push('/collector-live-map')} />

    <CollectorMapGpsCard />

    <AppButton title="Volver a mi recorrido" variant="secondary" icon="🚛" onPress={() => router.replace('/collector-route')} />
    <AppButton title="Actualizar mapa" variant="secondary" icon="🔄" onPress={refresh} />
  </AppScreen>;
}

function CollectorMapRouteCard() {
  const { fleet, assignedRouteId } = useSimulation();
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const vehicle = fleet.find((v) => v.routeId === assignedRouteId)!;
  const running = vehicle.status === 'en_curso';
  const outside = vehicleOutside(vehicle);
  const percent = Math.min(100, Math.round(vehicle.meters / routeLength(route.points) * 100));
  return <Card style={styles.routeCard}>
    <View style={styles.routeHead}>
      <View style={[styles.routeIcon, { backgroundColor: `${route.color}18` }]}>
        <Text style={styles.routeEmoji}>🗺️</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="title" style={styles.routeName}>{route.name}</Text>
        <Text type="small" themeColor="textSecondary">{route.sector}</Text>
      </View>
      <Badge tone={running ? 'green' : 'gray'} dot>{routeStatus(vehicle.status)}</Badge>
    </View>
    <View style={styles.pills}>
      <View style={styles.pill}><Text style={styles.pillIcon}>🕒</Text><Text style={styles.pillText}>{route.schedule}</Text></View>
      <View style={styles.pill}><Text style={styles.pillIcon}>🚚</Text><Text style={styles.pillText}>{route.truck}</Text></View>
    </View>
    <ProgressBar value={percent} color={route.color} />
    <View style={styles.statusRow}>
      <Badge tone={outside ? 'amber' : 'green'} dot>{outside ? 'Fuera de geocerca' : 'Dentro del sector'}</Badge>
      <Text type="small" themeColor="textSecondary">{percent}% del recorrido</Text>
    </View>
  </Card>;
}

function CollectorMapGpsCard() {
  const { fleet, assignedRouteId } = useSimulation();
  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const vehicle = fleet.find((v) => v.routeId === assignedRouteId)!;
  const outside = vehicleOutside(vehicle);
  const position = vehiclePosition(vehicle);
  return <Card>
    <View style={styles.gpsRow}>
      <View style={styles.gpsIcon}><Text style={styles.gpsEmoji}>📡</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold">Ubicación del camión</Text>
        <Text type="small" themeColor="textSecondary">{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text>
      </View>
      <Badge tone={outside ? 'amber' : 'green'} dot>{outside ? 'Alerta' : 'Normal'}</Badge>
    </View>
    <Text type="small" themeColor="textSecondary">{route.streets}</Text>
  </Card>;
}

const styles = StyleSheet.create({
  routeCard: { gap: 12 },
  routeHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  routeIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  routeEmoji: { fontSize: 24, lineHeight: 30 },
  routeName: { fontSize: 21, lineHeight: 27 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  pillIcon: { fontSize: 12, lineHeight: 17 },
  pillText: { color: UI.ink, fontSize: 11.5, lineHeight: 16, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  gpsIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  gpsEmoji: { fontSize: 20, lineHeight: 26 },
});

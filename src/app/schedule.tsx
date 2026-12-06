import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CollectionMap } from '@/components/collection-map';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, EmptyState, SectionTitle } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { cardShadow, UI } from '@/constants/theme';
import { routeLength } from '@/lib/georeferencing';
import { formatDistance } from '@/lib/route-geometry';
import {
  DAYS, SERVICE_TYPES,
  assignmentRoute, daysLabel, loadAssignments, locationLabel, matchesFilters, routeMeta, serviceIcon, serviceShort,
  shiftLabel, timeRange, todayDay,
  type AssignmentSource, type RouteAssignment,
} from '@/lib/route-assignments';

const ALL_DAYS = 'Todos';
const ALL_SERVICES = 'Todos';

export default function ScheduleScreen() {
  const insets = useSafeAreaInsets();
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [source, setSource] = useState<AssignmentSource>('demo');
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(ALL_DAYS);
  const [service, setService] = useState(ALL_SERVICES);
  const [streetsOpenId, setStreetsOpenId] = useState<string | null>(null);
  const [fullMapId, setFullMapId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadAssignments()
      .then((result) => {
        if (!active) return;
        setAssignments(result.assignments);
        setSource(result.source);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const today = todayDay();
  const visible = assignments.filter((item) => item.active
    && matchesFilters(item, { zone: 'Todas', day, service }));
  const fullMap = fullMapId ? visible.find((item) => item.id === fullMapId) ?? null : null;
  const fullRoute = fullMap ? assignmentRoute(fullMap) : null;

  return <AppScreen title="Cronograma distrital" subtitle="Pillcomarca · días y horarios de recojo">
    <NoticeBanner location="cronograma" />

    <SectionTitle action={<Badge tone="green" dot>{loading ? 'Cargando' : `${visible.length} ruta(s)`}</Badge>}>
      Filtra el cronograma
    </SectionTitle>
    <Card style={styles.filters}>
      <View style={styles.filterGroup}>
        <Text type="smallBold" style={styles.filterLabel}>Tipo de servicio</Text>
        <Chips values={[ALL_SERVICES, ...SERVICE_TYPES.map((item) => item.short)]} value={service} onChange={setService} />
      </View>
      <View style={styles.filterGroup}>
        <Text type="smallBold" style={styles.filterLabel}>Día de la semana</Text>
        <Chips values={[ALL_DAYS, ...DAYS.map((item) => item.short)]} value={day} onChange={setDay} />
      </View>
    </Card>

    <SectionTitle>Días y horas de paso</SectionTitle>

    {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((item) => {
      const meta = routeMeta(item.routeId);
      const mapRoute = assignmentRoute(item);
      const mapDistance = mapRoute ? routeLength(mapRoute.points) : null;
      const highlight = day === ALL_DAYS ? today : DAYS.find((value) => value.short === day)?.id;
      return <Card key={item.id} style={[styles.card, { borderLeftColor: meta.color }]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: `${meta.color}16` }]}>
            <Text style={styles.iconText}>{serviceIcon(item.service)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text type="subtitle" style={styles.routeName}>{item.routeName}</Text>
            <Text type="small" themeColor="textSecondary">{locationLabel(item)}</Text>
          </View>
          <Badge tone={item.service === 'segregacion' ? 'blue' : 'green'}>{serviceShort(item.service)}</Badge>
        </View>

        <View style={styles.timeRow}>
          <Text style={styles.timeIcon}>🕒</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold">{timeRange(item)}</Text>
            <Text type="small" themeColor="textSecondary">Turno {shiftLabel(item.shift).toLowerCase()} · Unidad {item.truck}</Text>
          </View>
          {item.days.includes(today) ? <Badge tone="green" dot>Pasa hoy</Badge> : null}
        </View>

        <View style={styles.days}>
          {DAYS.map((value) => {
            const on = item.days.includes(value.id);
            return <View key={value.id} style={[styles.dayPill, on && styles.dayPillOn, on && value.id === highlight && styles.dayPillHighlight]}>
              <Text style={[styles.dayText, on && styles.dayTextOn]}>{value.short}</Text>
            </View>;
          })}
        </View>
        <Text type="small" themeColor="textSecondary">{daysLabel(item.days)}</Text>

        <View style={styles.footRow}>
          <Text style={styles.footIcon}>👷</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold">{item.crew || 'Cuadrilla'}</Text>
            <Text type="small" themeColor="textSecondary">{item.driverName ? `Conductor: ${item.driverName}` : 'Conductor por asignar'}</Text>
          </View>
        </View>

        {mapRoute ? <>
          <View style={styles.traceRow}>
            <Badge tone="blue" dot>Mapa del recorrido</Badge>
            {mapDistance ? <Text type="small" themeColor="textSecondary">{formatDistance(mapDistance)}</Text> : null}
          </View>
          <View style={styles.traceMap}>
            <CollectionMap routes={[mapRoute]} height={210} viewportKey={`cronograma-${item.id}`} />
          </View>
          <AppButton compact variant="secondary" icon="🗺️" title="Ver mapa en pantalla completa"
            onPress={() => setFullMapId(item.id)} />
        </> : null}

        {item.notes ? <>
          <AppButton compact variant="outline" icon="🛣️"
            title={streetsOpenId === item.id ? 'Ocultar calles del recorrido' : 'Ver calles del recorrido'}
            onPress={() => setStreetsOpenId((current) => current === item.id ? null : item.id)} />
          {streetsOpenId === item.id ? <View style={styles.streets}>
            <Text type="small" themeColor="textSecondary">{item.notes}</Text>
          </View> : null}
        </> : null}
      </Card>;
    }) : <EmptyState icon="🗓️" title="Sin recojo para este filtro"
      description="Prueba con otro día o el servicio de camión recolector." />}

    <Text type="small" themeColor="textSecondary" style={styles.footnote}>
      {source === 'supabase'
        ? 'Cronograma leído desde Supabase y actualizado por la administración.'
        : 'Cronograma de demostración guardado en este dispositivo. Se sincronizará cuando se aplique la migración del Módulo 3.'}
    </Text>

    <Modal visible={!!fullMap} animationType="fade" statusBarTranslucent
      onRequestClose={() => setFullMapId(null)}>
      <View style={styles.fullScreen}>
        {fullRoute ? <CollectionMap chrome="full" routes={[fullRoute]}
          viewportKey={`cronograma-completo-${fullRoute.id}`} /> : null}
        <View pointerEvents="box-none" style={[styles.fullHeader, { paddingTop: insets.top + 10 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar mapa en pantalla completa"
            hitSlop={8} onPress={() => setFullMapId(null)}
            style={({ pressed }) => [styles.fullBack, pressed && styles.pressed]}>
            <Text style={styles.fullBackIcon}>←</Text>
          </Pressable>
          <View style={styles.fullTitleBox}>
            <Text style={styles.fullTitle} numberOfLines={1}>{fullMap?.routeName ?? 'Recorrido'}</Text>
            <Text style={styles.fullSubtitle} numberOfLines={1}>
              {fullMap ? locationLabel(fullMap) : ''}
              {fullRoute ? ` · ${formatDistance(routeLength(fullRoute.points))}` : ''}
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  </AppScreen>;
}

const styles = StyleSheet.create({
  filters: { gap: 14 },
  filterGroup: { gap: 7 },
  filterLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },

  card: { gap: 11, borderLeftWidth: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 22, lineHeight: 28 },
  routeName: { fontSize: 19, lineHeight: 25 },

  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.tint, borderRadius: 16, padding: 12 },
  timeIcon: { fontSize: 20, lineHeight: 26 },

  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayPill: { minWidth: 38, alignItems: 'center', backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  dayPillOn: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  dayPillHighlight: { borderColor: UI.primary, borderWidth: 1.5 },
  dayText: { color: '#8CA0B8', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  dayTextOn: { color: UI.primaryDark },

  footRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  footIcon: { fontSize: 17, lineHeight: 23 },
  traceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  traceMap: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  streets: { backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  footnote: { textAlign: 'center', fontSize: 11, lineHeight: 16, paddingHorizontal: 8 },

  fullScreen: { flex: 1, backgroundColor: '#E9EFF7' },
  fullHeader: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10 },
  fullBack: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  fullBackIcon: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: '800' },
  fullTitleBox: { flex: 1, minWidth: 0, backgroundColor: UI.surface, borderRadius: 14, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 12, paddingVertical: 8, ...cardShadow },
  fullTitle: { color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  fullSubtitle: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

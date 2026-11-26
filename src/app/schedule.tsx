import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { CollectionMap } from '@/components/collection-map';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { UI } from '@/constants/theme';
import { routeLength } from '@/lib/georeferencing';
import { formatDistance } from '@/lib/route-geometry';
import {
  DAYS, SERVICE_TYPES, ZONES,
  assignmentRoute, daysLabel, loadAssignments, locationLabel, matchesFilters, routeMeta, serviceIcon, serviceShort,
  shiftLabel, timeRange, todayDay,
  type AssignmentSource, type RouteAssignment,
} from '@/lib/route-assignments';

const ALL_DAYS = 'Todos';
const ALL_SERVICES = 'Todos';

export default function ScheduleScreen() {
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [source, setSource] = useState<AssignmentSource>('demo');
  const [loading, setLoading] = useState(true);
  const [zone, setZone] = useState('Todas');
  const [day, setDay] = useState(ALL_DAYS);
  const [service, setService] = useState(ALL_SERVICES);
  const [openTraceId, setOpenTraceId] = useState<string | null>(null);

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
  const visible = assignments.filter((item) => item.active && matchesFilters(item, { zone, day, service }));

  return <AppScreen title="Cronograma distrital" subtitle="Pillcomarca · días y horarios de recojo">
    <NoticeBanner location="cronograma" />
    <Notice>
      Cronograma de referencia del servicio municipal. Ante feriados, campañas o cambios de último minuto,
      revisa los avisos oficiales de la Municipalidad Distrital de Pillcomarca.
    </Notice>

    <SectionTitle action={<Badge tone="green" dot>{loading ? 'Cargando' : `${visible.length} ruta(s)`}</Badge>}>
      Filtra tu zona
    </SectionTitle>
    <Card style={styles.filters}>
      <View style={styles.filterGroup}>
        <Text type="smallBold" style={styles.filterLabel}>Zona o sector</Text>
        <Chips values={['Todas', ...ZONES]} value={zone} onChange={setZone} />
      </View>
      <View style={styles.filterGroup}>
        <Text type="smallBold" style={styles.filterLabel}>Día de la semana</Text>
        <Chips values={[ALL_DAYS, ...DAYS.map((item) => item.short)]} value={day} onChange={setDay} />
      </View>
      <View style={styles.filterGroup}>
        <Text type="smallBold" style={styles.filterLabel}>Tipo de servicio</Text>
        <Chips values={[ALL_SERVICES, ...SERVICE_TYPES.map((item) => item.short)]} value={service} onChange={setService} />
      </View>
    </Card>

    <SectionTitle>Días y horas de paso</SectionTitle>

    {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((item) => {
      const meta = routeMeta(item.routeId);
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
            <Text type="smallBold">{item.crew || 'Cuadrilla municipal'}</Text>
            <Text type="small" themeColor="textSecondary">{item.driverName ? `Conductor: ${item.driverName}` : 'Conductor por asignar'}</Text>
          </View>
        </View>

        {item.notes ? <Text type="small" themeColor="textSecondary">{item.notes}</Text> : null}

        {item.geometry.length > 1 ? <>
          <View style={styles.traceRow}>
            <Badge tone="blue" dot>Recorrido en mapa</Badge>
            <Text type="small" themeColor="textSecondary">
              {formatDistance(item.distanceMeters ?? routeLength(item.geometry))}
            </Text>
          </View>
          <AppButton compact variant="secondary" icon="🗺️"
            title={openTraceId === item.id ? 'Ocultar recorrido' : 'Ver recorrido en el mapa'}
            onPress={() => setOpenTraceId((current) => current === item.id ? null : item.id)} />
          {openTraceId === item.id ? <View style={styles.traceMap}>
            <CollectionMap routes={[assignmentRoute(item)!]} height={230} viewportKey={`cronograma-${item.id}`} />
          </View> : null}
        </> : null}
      </Card>;
    }) : <EmptyState icon="🗓️" title="Sin recojo para este filtro"
      description="Prueba con otra zona, otro día o el servicio de recolección general." />}

    <Text type="small" themeColor="textSecondary" style={styles.footnote}>
      {source === 'supabase'
        ? 'Cronograma leído desde Supabase y actualizado por la municipalidad.'
        : 'Cronograma de demostración guardado en este dispositivo. Se sincronizará cuando se aplique la migración del Módulo 3.'}
    </Text>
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
  footnote: { textAlign: 'center', fontSize: 11, lineHeight: 16, paddingHorizontal: 8 },
});

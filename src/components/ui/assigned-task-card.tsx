import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, EmptyState, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import {
  DAYS, daysLabel, helpersLabel, loadAssignments, locationLabel, resolveDriverAssignment, routeMeta,
  serviceIcon, serviceShort, shiftLabel, timeRange, todayDay,
  type RouteAssignment,
} from '@/lib/route-assignments';
import { applyRouteGeometry, isDetailedRoute } from '@/lib/georeferencing';
import { useSession } from '@/lib/session';
import { useSimulation } from '@/lib/simulation';

/**
 * "Mi ruta y tarea asignada" for drivers. Reads the Module 3 programming and can
 * link the assignment to the simulated route followed by the rest of the screen.
 */
export function AssignedTaskCard() {
  const { profile } = useSession();
  const { assignedRouteId, fleet, startAssigned, setAssignedRoute, refreshRoutes } = useSimulation();
  const [assignment, setAssignment] = useState<RouteAssignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadAssignments()
      .then((result) => {
        if (!active) return;
        const next = resolveDriverAssignment(result.assignments, profile?.id || '', profile?.name);
        setAssignment(next);
        // El trazo diseñado en el panel reemplaza la ruta de referencia del mapa
        // solo si tiene detalle suficiente; si es el tramo recto antiguo, se
        // conserva el recorrido real.
        if (next && isDetailedRoute(next.geometry) && applyRouteGeometry(next.routeId, next.geometry)) {
          refreshRoutes();
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profile?.id, profile?.name, refreshRoutes]);

  if (loading) return <Card style={styles.loading}>
    <ActivityIndicator color={UI.primary} />
    <Text type="small" themeColor="textSecondary">Cargando tu tarea asignada…</Text>
  </Card>;

  if (!assignment) return <EmptyState icon="🗓️" title="Sin tarea asignada"
    description="La administración todavía no registró una ruta para tu turno. Consulta con el administrador." />;

  const meta = routeMeta(assignment.routeId);
  const linked = assignment.routeId === assignedRouteId;
  const vehicle = fleet.find((item) => item.routeId === assignedRouteId);
  const running = vehicle?.status === 'en_curso';
  const today = todayDay();

  return <Card style={{ gap: 12 }}>
    <View style={styles.head}>
      <View style={[styles.icon, { backgroundColor: `${meta.color}18` }]}>
        <Text style={styles.iconText}>🗓️</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Mi ruta y tarea asignada</Badge>
        <Text type="subtitle">{assignment.routeName}</Text>
        <Text type="small" themeColor="textSecondary">{locationLabel(assignment)}</Text>
      </View>
      <View style={[styles.colorDot, { backgroundColor: meta.color }]} />
    </View>

    <View style={styles.pills}>
      <View style={styles.pill}>
        <Text style={styles.pillIcon}>🕒</Text>
        <Text style={styles.pillText}>{timeRange(assignment)}</Text>
      </View>
      <View style={styles.pill}>
        <Text style={styles.pillIcon}>🚚</Text>
        <Text style={styles.pillText}>{assignment.truck || 'Sin unidad'}</Text>
      </View>
      <View style={styles.pill}>
        <Text style={styles.pillIcon}>{serviceIcon(assignment.service)}</Text>
        <Text style={styles.pillText}>{serviceShort(assignment.service)}</Text>
      </View>
    </View>

    <View style={styles.weekBox}>
      <View style={styles.weekHead}>
        <Text type="smallBold">Programación semanal</Text>
        <Badge tone="gray">Turno {shiftLabel(assignment.shift).toLowerCase()}</Badge>
      </View>
      <View style={styles.days}>
        {DAYS.map((day) => {
          const on = assignment.days.includes(day.id);
          return <View key={day.id} style={[styles.dayPill, on && styles.dayPillOn, day.id === today && styles.dayPillToday]}>
            <Text style={[styles.dayText, on && styles.dayTextOn]}>{day.short}</Text>
          </View>;
        })}
      </View>
      <Text type="small" themeColor="textSecondary">{daysLabel(assignment.days)}</Text>
    </View>

    <View style={styles.crewBox}>
      <Text style={styles.crewIcon}>👷</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text type="smallBold">{assignment.driverName || 'Conductor por asignar'}</Text>
        <Text type="small" themeColor="textSecondary">{assignment.crew || 'Cuadrilla por asignar'}</Text>
        <Text type="small" themeColor="textSecondary">🧑‍🤝‍🧑 Ayudantes: {helpersLabel(assignment)}</Text>
      </View>
      {assignment.days.includes(today) ? <Badge tone="green" dot>Hoy te toca</Badge> : <Badge tone="gray">Hoy no hay turno</Badge>}
    </View>

    {assignment.notes ? <Text type="small" themeColor="textSecondary">{assignment.notes}</Text> : null}

    {notice ? <Notice success>{notice}</Notice> : null}

    {linked ? (
      <AppButton icon={running ? '⏳' : '▶'} title={running ? 'Recorrido en curso' : 'Iniciar recorrido'}
        disabled={running} onPress={startAssigned} />
    ) : (
      <AppButton icon="🔗" title="Vincular a mi recorrido" onPress={() => {
        setAssignedRoute(assignment.routeId);
        setNotice(`Ruta ${assignment.routeName} vinculada. El mapa y el avance ahora siguen esta asignación.`);
      }} />
    )}

    <Text type="small" themeColor="textSecondary" style={styles.help}>
      Asignación del Módulo 3. El administrador puede actualizarla desde el panel de programación.
    </Text>
  </Card>;
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 25, lineHeight: 31 },
  colorDot: { width: 10, height: 10, borderRadius: 5 },

  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  pillIcon: { fontSize: 12, lineHeight: 17 },
  pillText: { color: '#3B4F68', fontSize: 11, lineHeight: 16, fontWeight: '700' },

  weekBox: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12, gap: 8 },
  weekHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayPill: { minWidth: 38, alignItems: 'center', backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  dayPillOn: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  dayPillToday: { borderColor: UI.primary, borderWidth: 1.5 },
  dayText: { color: '#8CA0B8', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  dayTextOn: { color: UI.primaryDark },

  crewBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  crewIcon: { fontSize: 20, lineHeight: 26 },
  help: { fontSize: 11, lineHeight: 16 },
});

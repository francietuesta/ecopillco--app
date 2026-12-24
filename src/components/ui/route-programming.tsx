import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { CollectionMap } from '@/components/collection-map';
import { RouteDrawPanel } from '@/components/route-draw-panel';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { GpsDeviceRoutes } from '@/components/ui/gps-device-routes';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES, routeLength, type Coordinate } from '@/lib/georeferencing';
import { formatDistance, instantSummary, routeFromPoints, simplifyRoute, summarizeRoute, toGeoJSON } from '@/lib/route-geometry';
import { REAL_ROUTES } from '@/lib/route-catalog';
import {
  DAYS, MAX_HELPERS, SERVICE_TYPES, SHIFTS, ZONES,
  activeAssignments, assignmentRoute, cleanHelpers, dayLabel, deleteAssignment, deleteRoute, draftFrom,
  emptyDraft, emptyRouteDraft, helpersLabel, knownDrivers, loadAssignments, locationLabel, routeMeta,
  saveAssignment, serviceIcon, serviceShort, shiftLabel, sortAssignments, timeRange, todayDay, validateDraft,
  type AssignmentDraft, type AssignmentSource, type DayId, type RouteAssignment,
} from '@/lib/route-assignments';

/**
 * Admin panel for Module 3 · rutas y horarios.
 *
 * Presenta la programación como una agenda interna de cuadrillas: una vista
 * diaria por turnos, una matriz semanal cuadrilla × día y el listado editable
 * con el formulario de creación/edición.
 */

type ViewId = 'dia' | 'semana' | 'lista';

const VIEWS: { id: ViewId; label: string; icon: string }[] = [
  { id: 'dia', label: 'Día', icon: '📅' },
  { id: 'semana', label: 'Semana', icon: '🗓️' },
  { id: 'lista', label: 'Listado', icon: '▤' },
];

/** Nombre visible de la cuadrilla responsable de una asignación. */
function crewOf(assignment: RouteAssignment): string {
  const crew = assignment.crew.trim();
  if (crew) return crew;
  const driver = assignment.driverName.trim();
  return driver ? `Cuadrilla de ${driver}` : 'Sin cuadrilla asignada';
}

function byStartTime(a: RouteAssignment, b: RouteAssignment) {
  return a.startTime.localeCompare(b.startTime);
}

export function RouteProgramming() {
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [source, setSource] = useState<AssignmentSource>('demo');
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewId>('dia');
  const [selectedDay, setSelectedDay] = useState<DayId>(() => todayDay());
  const [zoneFilter, setZoneFilter] = useState('Todas');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AssignmentDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmRouteId, setConfirmRouteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<{ done: number; total: number } | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const [showGeoJSON, setShowGeoJSON] = useState(false);
  const summaryJob = useRef(0);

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

  const patch = (values: Partial<AssignmentDraft>) => setDraft((current) => ({ ...current, ...values }));

  const toggleDay = (day: DayId) => setDraft((current) => ({
    ...current,
    days: current.days.includes(day) ? current.days.filter((item) => item !== day) : [...current.days, day],
  }));

  const addHelper = () => setDraft((current) => current.helpers.length >= MAX_HELPERS
    ? current
    : { ...current, helpers: [...current.helpers, ''] });

  const setHelper = (index: number, value: string) => setDraft((current) => ({
    ...current,
    helpers: current.helpers.map((name, position) => position === index ? value : name),
  }));

  const removeHelper = (index: number) => setDraft((current) => ({
    ...current,
    helpers: current.helpers.filter((_, position) => position !== index),
  }));

  const openCreate = () => {
    setDraft(emptyDraft());
    setError('');
    setDrawing(false);
    setAnalyzing(false);
    setAnalysisProgress(null);
    setSummaryError('');
    setShowGeoJSON(false);
    setEditing(true);
  };

  const openNewRoute = () => {
    setDraft(emptyRouteDraft(assignments));
    setError('');
    setDrawing(false);
    setAnalyzing(false);
    setAnalysisProgress(null);
    setSummaryError('');
    setShowGeoJSON(false);
    setEditing(true);
  };

  const openEdit = (assignment: RouteAssignment) => {
    setDraft(draftFrom(assignment));
    setError('');
    setDrawing(false);
    setAnalyzing(false);
    setAnalysisProgress(null);
    setSummaryError('');
    setShowGeoJSON(false);
    setEditing(true);
  };

  /** Aplica el trazo dibujado y completa la distancia, el resumen y el GeoJSON. */
  const applyTrace = (raw: Coordinate[]) => {
    const geometry = simplifyRoute(raw, 5);
    const distance = Math.round(routeLength(geometry));
    const job = ++summaryJob.current;
    setDraft((current) => ({
      ...current, geometry, distanceMeters: distance, routeSummary: instantSummary(geometry),
    }));
    setDrawing(false);
    setShowGeoJSON(false);
    setAnalyzing(true);
    setAnalysisProgress(null);
    setSummaryError('');
    void summarizeRoute(geometry, (done, total) => {
      if (job === summaryJob.current) setAnalysisProgress({ done, total });
    })
      .then((result) => {
        if (job === summaryJob.current) setDraft((current) => ({ ...current, routeSummary: result.summary }));
      })
      .catch(() => {
        if (job === summaryJob.current) setSummaryError('No pudimos detectar las calles automáticamente. Escribe el resumen a mano.');
      })
      .finally(() => {
        if (job === summaryJob.current) {
          setAnalyzing(false);
          setAnalysisProgress(null);
        }
      });
  };

  const clearTrace = () => {
    summaryJob.current += 1;
    setDraft((current) => ({ ...current, geometry: [], distanceMeters: null, routeSummary: '' }));
    setAnalyzing(false);
    setAnalysisProgress(null);
    setSummaryError('');
    setShowGeoJSON(false);
  };

  const save = async () => {
    const problem = validateDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await saveAssignment(draft);
      setAssignments((list) => sortAssignments([
        result.assignment,
        ...list.filter((item) => item.id !== result.assignment.id),
      ]));
      setEditing(false);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Cuadrilla guardada y sincronizada con Supabase: ${result.assignment.routeName} · ${result.assignment.zone}.`
        : 'Cuadrilla guardada en este dispositivo. Aplica la migración SQL del Módulo 3 para sincronizarla con Supabase.');
    } catch {
      setError('No se pudo guardar la programación. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id); setError(''); setNotice('');
    try {
      const result = await deleteAssignment(id);
      setAssignments((list) => list.filter((item) => item.id !== id));
      setConfirmId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Cuadrilla eliminada de este dispositivo y de Supabase.'
        : 'Cuadrilla eliminada de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No se pudo eliminar la cuadrilla. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const removeRoute = async (routeId: string) => {
    setDeleting(`route:${routeId}`); setError(''); setNotice('');
    try {
      const result = await deleteRoute(routeId);
      setAssignments((list) => list.filter((item) => item.routeId !== routeId));
      setConfirmRouteId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Ruta eliminada: cuadrillas, geocerca y GPS liberados.'
        : 'Ruta eliminada de este dispositivo. Se sincronizará cuando haya sesión administrativa.');
    } catch {
      setError('No se pudo eliminar la ruta. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const today = todayDay();
  const activeList = activeAssignments(assignments);
  const mapRoutes = activeList
    .map((item) => assignmentRoute(item))
    .filter((item): item is NonNullable<typeof item> => !!item);
  const drivers = knownDrivers(assignments);
  const zoneNames = Array.from(new Set(activeList.map((item) => item.zone)));

  // Cuadrillas únicas con su carga semanal, para la matriz y el resumen.
  const crewNames = Array.from(new Set(activeList.map(crewOf))).sort((a, b) => a.localeCompare(b));
  const crews = crewNames.map((name) => {
    const items = activeList.filter((item) => crewOf(item) === name);
    const days = new Set(items.flatMap((item) => item.days));
    const people = Array.from(new Set(items.map((item) => item.driverName.trim()).filter(Boolean)));
    const helpers = Array.from(new Set(items.flatMap((item) => cleanHelpers(item.helpers || []))));
    return { name, items, days: days.size, people, helperCount: helpers.length };
  });

  // Programación del día seleccionado, agrupada por turno.
  const dayItems = activeList
    .filter((item) => item.days.includes(selectedDay))
    .sort((a, b) => SHIFTS.findIndex((shift) => shift.id === a.shift) - SHIFTS.findIndex((shift) => shift.id === b.shift) || byStartTime(a, b));

  const visible = assignments.filter((item) => zoneFilter === 'Todas' || item.zone === zoneFilter);
  const traceMeta = routeMeta(draft.routeId);
  const trace = draft.geometry.length > 1
    ? routeFromPoints(draft.geometry, traceMeta.color, 'Trazo de la ruta', traceMeta.truck)
    : null;
  const traceDistance = draft.distanceMeters ?? (draft.geometry.length > 1 ? Math.round(routeLength(draft.geometry)) : 0);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <View style={styles.titleBadges}>
          <Badge tone="green" dot>Programación</Badge>
          <Badge tone="gray">Uso interno</Badge>
        </View>
        <Text type="subtitle">Cuadrillas de recolección</Text>
        <Text type="small" themeColor="textSecondary">
          Organiza al personal por día, turno y zona. Esta agenda alimenta la app del conductor y el cronograma que ven los vecinos.
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
        <AppButton compact variant="secondary" icon="＋" title="Nueva ruta" onPress={openNewRoute} />
        <AppButton compact icon="＋" title="Nueva cuadrilla" onPress={openCreate} />
      </View>
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source !== 'supabase' ? <Notice>La programación se guarda en este dispositivo. Para guardarla también en Supabase, inicia sesión con una cuenta administrativa registrada en Supabase y aplica la migración del Módulo 3.</Notice> : null}

    <View style={styles.stats}>
      <Stat value={crews.length} label="cuadrillas activas" icon="👷" />
      <Stat value={activeList.length} label="rutas programadas" icon="🚛" />
      <Stat value={zoneNames.length} label="zonas cubiertas" icon="📍" />
    </View>

    <SectionTitle action={<Badge tone="blue">{mapRoutes.length} con trazo</Badge>}>Mapa de rutas</SectionTitle>
    {mapRoutes.length
      ? <CollectionMap routes={mapRoutes} height={360}
          viewportKey={`programacion-${mapRoutes.map((item) => item.id).join(':')}`} />
      : <Notice>Las rutas todavía no tienen trazo. Edita una cuadrilla y usa «Dibujar ruta en el mapa».</Notice>}

    <GpsDeviceRoutes key={`gps-${assignments.map((item) => item.routeId).join(',')}`} assignments={assignments} />

    <View style={styles.segment}>
      {VIEWS.map((item) => {
        const on = view === item.id;
        return <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on}
          onPress={() => setView(item.id)}
          style={({ pressed }) => [styles.segmentItem, on && styles.segmentItemActive, pressed && { opacity: 0.85 }]}>
          <Text style={[styles.segmentText, on && styles.segmentTextActive]}>{item.icon}  {item.label}</Text>
        </Pressable>;
      })}
    </View>

    {view === 'dia' ? <>
      <View style={styles.dayStrip}>
        {DAYS.map((day) => {
          const on = day.id === selectedDay;
          const count = activeList.filter((item) => item.days.includes(day.id)).length;
          return <Pressable key={day.id} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={`${day.label}: ${count} rutas programadas`} onPress={() => setSelectedDay(day.id)}
            style={({ pressed }) => [styles.dayChip, day.id === today && styles.dayChipToday, on && styles.dayChipActive, pressed && { opacity: 0.85 }]}>
            <Text style={[styles.dayChipText, on && styles.dayChipTextOn]}>{day.short}</Text>
            <Text style={[styles.dayChipCount, on && styles.dayChipTextOn]}>{count}</Text>
          </Pressable>;
        })}
      </View>

      <SectionTitle action={<Badge tone="gray">{dayItems.length} ruta(s)</Badge>}>
        {`Programación del ${dayLabel(selectedDay).toLowerCase()}${selectedDay === today ? ' · hoy' : ''}`}
      </SectionTitle>

      {loading ? <ActivityIndicator color={UI.primary} /> : dayItems.length ? SHIFTS.map((shift) => {
        const items = dayItems.filter((item) => item.shift === shift.id);
        if (!items.length) return null;
        return <View key={shift.id} style={styles.shiftBlock}>
          <View style={styles.shiftHead}>
            <Text style={styles.shiftIcon}>{shift.icon}</Text>
            <Text type="smallBold">Turno {shift.label.toLowerCase()}</Text>
            <Text type="small" themeColor="textSecondary" style={styles.shiftRange}>{shift.range}</Text>
          </View>
          <View style={styles.crewGrid}>
            {items.map((item) => {
              const meta = routeMeta(item.routeId);
              return <Card key={item.id} style={[styles.crewCard, { borderLeftColor: meta.color }]}>
                <View style={styles.crewHead}>
                  <View style={styles.crewAvatar}><Text style={styles.crewAvatarText}>👥</Text></View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={styles.crewName} numberOfLines={1}>{crewOf(item)}</Text>
                    <Text type="small" themeColor="textSecondary" numberOfLines={1}>{item.routeName} · {item.truck || 'Sin unidad'}</Text>
                  </View>
                  <Badge tone={item.service === 'segregacion' ? 'blue' : 'green'}>{serviceShort(item.service)}</Badge>
                </View>
                <View style={styles.crewMeta}>
                  <View style={styles.metaPill}><Text style={styles.metaText}>🕒 {timeRange(item)}</Text></View>
                  <View style={styles.metaPill}><Text style={styles.metaText} numberOfLines={1}>📍 {item.zone}</Text></View>
                </View>
                <Text type="small" themeColor="textSecondary" numberOfLines={1}>🧭 {locationLabel(item)}</Text>
                <View style={styles.crewFoot}>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text type="small" themeColor="textSecondary" numberOfLines={1}>
                      👤 Conductor: {item.driverName || 'Por asignar'}
                    </Text>
                    <Text type="small" themeColor="textSecondary" numberOfLines={2}>
                      🧑‍🤝‍🧑 Ayudantes: {helpersLabel(item)}
                    </Text>
                  </View>
                  <AppButton compact variant="secondary" title="Editar" onPress={() => openEdit(item)} />
                </View>
              </Card>;
            })}
          </View>
        </View>;
      }) : <EmptyState icon="🗓️" title="Sin cuadrillas este día"
        description="No hay rutas programadas para este día. Cambia el día o crea una nueva cuadrilla para cubrirlo." />}
    </> : null}

    {view === 'semana' ? <>
      <SectionTitle action={<Badge tone="gray">{crews.length} cuadrilla(s)</Badge>}>Programación semanal</SectionTitle>
      <Text type="small" themeColor="textSecondary">
        Cada fila es una cuadrilla y cada columna un día. La franja azul marca el día de hoy.
      </Text>
      {loading ? <ActivityIndicator color={UI.primary} /> : crews.length ? <>
        <View style={styles.tableScroll}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tableContent}>
            <View style={styles.table}>
              <View style={[styles.tableRow, styles.tableHead]}>
                <View style={styles.crewCol}><Text style={styles.headText}>Cuadrilla</Text></View>
                {DAYS.map((day) => <View key={day.id} style={[styles.dayCol, day.id === today && styles.dayColToday]}>
                  <Text style={[styles.headText, day.id === today && styles.headTextToday]}>{day.short}</Text>
                </View>)}
              </View>
              {crews.map((crew) => <View key={crew.name} style={styles.tableRow}>
                <View style={styles.crewCol}>
                  <View style={styles.crewCellAvatar}><Text style={styles.crewCellEmoji}>👥</Text></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.crewCellName} numberOfLines={1}>{crew.name}</Text>
                    <Text style={styles.crewCellDetail} numberOfLines={1}>
                      {crew.days} día(s){crew.people.length ? ` · ${crew.people[0]}` : ''}{crew.helperCount ? ` · ${crew.helperCount} ayudante(s)` : ''}
                    </Text>
                  </View>
                </View>
                {DAYS.map((day) => {
                  const items = crew.items.filter((item) => item.days.includes(day.id)).sort(byStartTime);
                  return <View key={day.id} style={[styles.dayCol, day.id === today && styles.dayColToday]}>
                    {items.length ? items.map((item) => {
                      const meta = routeMeta(item.routeId);
                      return <View key={item.id} style={[styles.cellChip, { borderLeftColor: meta.color }]}>
                        <Text style={styles.cellTime}>{timeRange(item)}</Text>
                        <Text style={styles.cellRoute} numberOfLines={1}>{serviceIcon(item.service)} {item.zone}</Text>
                      </View>;
                    }) : <Text style={styles.cellEmpty}>—</Text>}
                  </View>;
                })}
              </View>)}
            </View>
          </ScrollView>
        </View>
        <View style={styles.legend}>
          {DEMO_ROUTES.map((route) => <View key={route.id} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: route.color }]} />
            <Text type="small" themeColor="textSecondary">{route.name}</Text>
          </View>)}
        </View>
      </> : <EmptyState icon="🗓️" title="Aún no hay cuadrillas"
        description="Crea la primera cuadrilla para ver la matriz diaria y semanal de recolección." />}
    </> : null}

    {view === 'lista' ? <>
      <SectionTitle action={<Badge tone="gray">{visible.length} programada(s)</Badge>}>Todas las cuadrillas</SectionTitle>
      <Chips values={['Todas', ...ZONES]} value={zoneFilter} onChange={setZoneFilter} />

      {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((item) => {
        const meta = routeMeta(item.routeId);
        const mapRoute = assignmentRoute(item);
        return <Card key={item.id} style={[styles.assignmentCard, { borderLeftColor: meta.color }, !item.active && styles.inactiveCard]}>
          <View style={styles.assignmentHead}>
            <View style={[styles.routeIcon, { backgroundColor: `${meta.color}16` }]}>
              <Text style={styles.routeEmoji}>{serviceIcon(item.service)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={styles.crewName} numberOfLines={1}>{crewOf(item)}</Text>
              <Text type="small" themeColor="textSecondary" numberOfLines={1}>{item.routeName} · {item.truck}</Text>
            </View>
            <Badge tone={item.service === 'segregacion' ? 'blue' : 'green'}>{serviceShort(item.service)}</Badge>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>🕒</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text type="smallBold">{timeRange(item)}</Text>
                <Text type="small" themeColor="textSecondary">Turno {shiftLabel(item.shift).toLowerCase()}</Text>
              </View>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>👷</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text type="smallBold" numberOfLines={1}>{item.driverName || 'Sin conductor'}</Text>
                <Text type="small" themeColor="textSecondary" numberOfLines={1}>{item.crew || 'Sin cuadrilla'}</Text>
              </View>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>🧑‍🤝‍🧑</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text type="smallBold" numberOfLines={1}>
                  {cleanHelpers(item.helpers || []).length
                    ? `${cleanHelpers(item.helpers || []).length} ayudante(s)`
                    : 'Sin ayudantes'}
                </Text>
                <Text type="small" themeColor="textSecondary" numberOfLines={2}>{helpersLabel(item)}</Text>
              </View>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaIcon}>📍</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text type="smallBold" numberOfLines={1}>{item.zone}</Text>
                <Text type="small" themeColor="textSecondary" numberOfLines={1}>{locationLabel(item)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.days}>
            {DAYS.map((day) => {
              const on = item.days.includes(day.id);
              return <View key={day.id} style={[styles.dayPill, on && styles.dayPillOn]}>
                <Text style={[styles.dayText, on && styles.dayTextOn]}>{day.short}</Text>
              </View>;
            })}
          </View>

          {item.notes ? <Text type="small" themeColor="textSecondary">{item.notes}</Text> : null}

          {mapRoute ? <View style={styles.traceRow}>
            <Badge tone="blue" dot>Recorrido de la ruta</Badge>
            <Text type="small" themeColor="textSecondary" numberOfLines={2} style={{ flex: 1 }}>
              {formatDistance(routeLength(mapRoute.points))}
              {item.routeSummary ? ` · ${item.routeSummary}` : ''}
            </Text>
          </View> : null}

          <View style={styles.actionRow}>
            {item.active ? <Badge tone="green" dot>Activa</Badge> : <Badge tone="gray">Inactiva</Badge>}
            <View style={styles.actionButtons}>
              <AppButton compact variant="secondary" title="Editar" disabled={!!deleting} onPress={() => openEdit(item)} />
              <AppButton compact variant="danger" title="Eliminar" loading={deleting === item.id} disabled={!!deleting} onPress={() => setConfirmId(item.id)} />
              <AppButton compact variant="outline" title="Eliminar ruta" disabled={!!deleting} onPress={() => setConfirmRouteId(item.routeId)} />
            </View>
          </View>

          {confirmId === item.id ? <View style={styles.confirmBox}>
            <Text type="small" style={{ flex: 1 }}>¿Eliminar esta cuadrilla del cronograma?</Text>
            <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === item.id} onPress={() => void remove(item.id)} />
            <AppButton compact variant="secondary" title="Cancelar" disabled={!!deleting} onPress={() => setConfirmId(null)} />
          </View> : null}

          {confirmRouteId === item.routeId ? <View style={styles.confirmBox}>
            <Text type="small" style={{ flex: 1 }}>
              ¿Eliminar la ruta {item.routeName || item.routeId} y todas sus cuadrillas? Se quitará su geocerca y se liberarán sus GPS.
            </Text>
            <AppButton compact variant="danger" title="Sí, eliminar ruta" loading={deleting === `route:${item.routeId}`} onPress={() => void removeRoute(item.routeId)} />
            <AppButton compact variant="secondary" title="Cancelar" disabled={!!deleting} onPress={() => setConfirmRouteId(null)} />
          </View> : null}
        </Card>;
      }) : <EmptyState icon="🗓️" title="Sin cuadrillas para esta zona"
        description="Cambia el filtro o crea una nueva cuadrilla para la zona seleccionada." />}
    </> : null}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => {
      if (saving) return;
      if (drawing) { setDrawing(false); return; }
      setEditing(false);
    }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        {drawing ? <RouteDrawPanel initial={draft.geometry} color={routeMeta(draft.routeId).color}
          onCancel={() => setDrawing(false)} onDone={applyTrace} /> : <>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Programación · uso interno</Badge>
              {draft.id ? null : <Badge tone={REAL_ROUTES.some((route) => route.id === draft.routeId) ? 'blue' : 'green'} dot>
                {REAL_ROUTES.some((route) => route.id === draft.routeId) ? `Cuadrilla · ${draft.routeId}` : `Ruta nueva · ${draft.routeId}`}
              </Badge>}
              <Text type="title">{draft.id ? 'Editar cuadrilla' : 'Nueva cuadrilla'}</Text>
              <Text type="small" themeColor="textSecondary">
                Define la ruta, el responsable y el horario que verán el conductor y los vecinos.
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar formulario" disabled={saving}
              onPress={() => setEditing(false)} style={styles.closeButton}>
              <Text style={styles.closeIcon}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Ruta de recolección</Text>
            <Chips values={REAL_ROUTES.map((route) => route.code)} value={draft.routeName}
              onChange={(code) => {
                const route = REAL_ROUTES.find((item) => item.code === code);
                // Solo se copian los datos operativos de la ruta. La calle de
                // referencia y las notas las escribe el administrador: no deben
                // rellenarse con la dirección del catálogo.
                if (route) patch({
                  routeId: route.id, routeName: route.code, zone: route.zone,
                  service: route.service, days: [route.day],
                  shift: 'manana', startTime: route.startTime, endTime: route.endTime,
                });
              }} />
            <Field label="Nombre de la ruta" icon="🛣️" value={draft.routeName}
              placeholder="Ej. RUTA I" maxLength={80}
              onChangeText={(routeName) => patch({ routeName })} />
            <Field label="Vehículo / unidad" icon="🚚" value={draft.truck}
              placeholder="Ej. HINNO EAF-022" maxLength={80}
              hint="Déjalo vacío si aún no tiene unidad asignada."
              onChangeText={(truck) => patch({ truck })} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Trazo del recorrido</Text>
            <Text type="small" themeColor="textSecondary" style={styles.hint}>
              Dibuja sobre el mapa el inicio, el recorrido y el fin. Al terminar se completan los
              waypoints, la distancia y el resumen de calles.
            </Text>

            {trace ? <>
              <View style={styles.tracePreview} pointerEvents="none">
                <CollectionMap routes={[trace]} height={210} viewportKey={`trazo-${draft.id || 'nuevo'}-${draft.geometry.length}`} />
              </View>
              <View style={styles.traceStats}>
                <Badge tone="blue">📍 {draft.geometry.length} puntos</Badge>
                <Badge tone="green">📏 {formatDistance(traceDistance)}</Badge>
              </View>
              <Text type="small" themeColor="textSecondary">
                Inicio {draft.geometry[0].latitude.toFixed(5)}, {draft.geometry[0].longitude.toFixed(5)}
                {' · '}Fin {draft.geometry[draft.geometry.length - 1].latitude.toFixed(5)}, {draft.geometry[draft.geometry.length - 1].longitude.toFixed(5)}
              </Text>
            </> : <Text type="small" themeColor="textSecondary">
              Aún no hay trazo. Usa «Dibujar ruta en el mapa» para diseñar el recorrido del camión.
            </Text>}

            <View style={styles.traceActions}>
              <AppButton compact icon="✏️" title={trace ? 'Editar trazo' : 'Dibujar ruta en el mapa'}
                onPress={() => { setShowGeoJSON(false); setDrawing(true); }} />
              {trace ? <AppButton compact variant="danger" icon="🗑" title="Borrar trazo" onPress={clearTrace} /> : null}
            </View>

            {trace ? <>
              <Pressable accessibilityRole="button" onPress={() => setShowGeoJSON((value) => !value)}>
                <Text type="small" style={styles.geoToggle}>
                  {showGeoJSON ? 'Ocultar' : 'Ver'} waypoints y GeoJSON
                </Text>
              </Pressable>
              {showGeoJSON ? <View style={styles.geoBox}>
                <ScrollView style={styles.geoScroll} nestedScrollEnabled>
                  <Text selectable style={styles.geoText}>
                    {draft.geometry.map((p, index) => `${index + 1}. ${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`).join('\n')}
                  </Text>
                  <Text selectable style={styles.geoText}>{JSON.stringify(toGeoJSON(draft.geometry))}</Text>
                </ScrollView>
              </View> : null}

              {analyzing ? <View style={styles.analyzing}>
                <ActivityIndicator color={UI.primary} />
                <Text type="small" themeColor="textSecondary">
                  {analysisProgress && analysisProgress.done > 0
                    ? `Detectando calles… ${analysisProgress.done} de ${analysisProgress.total}. Puede tardar unos segundos.`
                    : 'Detectando calles del recorrido…'}
                </Text>
              </View> : null}
              {summaryError ? <Notice error>{summaryError}</Notice> : null}

              <Field label="Resumen de la ruta" icon="🧭" multiline value={draft.routeSummary}
                placeholder="Calles principales y distancia"
                hint="Se completa automáticamente con hasta 12 calles según la distancia; puedes corregirlo."
                onChangeText={(routeSummary) => patch({ routeSummary })} />
            </> : null}
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Zona / sector de Pillcomarca</Text>
            <Chips values={ZONES} value={draft.zone} onChange={(zone) => patch({ zone })} />
            <Field label="Calle o referencia" icon="📍" placeholder="Ej. Jr. Los Álamos, frente a la losa"
              value={draft.sector} onChangeText={(sector) => patch({ sector })} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Tipo de servicio</Text>
            <Chips values={SERVICE_TYPES.map((type) => type.short)} value={serviceShort(draft.service)}
              onChange={(short) => {
                const match = SERVICE_TYPES.find((type) => type.short === short);
                if (match) patch({ service: match.id });
              }} />
            <Text type="small" themeColor="textSecondary" style={styles.hint}>
              {SERVICE_TYPES.find((type) => type.id === draft.service)?.detail}
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Días de recojo</Text>
            <View style={styles.days}>
              {DAYS.map((day) => {
                const on = draft.days.includes(day.id);
                return <Pressable key={day.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  aria-checked={on} onPress={() => toggleDay(day.id)}
                  style={({ pressed }) => [styles.dayToggle, on && styles.dayToggleOn, pressed && { opacity: 0.85 }]}>
                  <Text style={[styles.dayToggleText, on && styles.dayToggleTextOn]}>{day.label}</Text>
                </Pressable>;
              })}
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Turno y horario</Text>
            <Chips values={SHIFTS.map((shift) => shift.label)} value={shiftLabel(draft.shift)}
              onChange={(label) => {
                const match = SHIFTS.find((shift) => shift.label === label);
                if (match) patch({ shift: match.id });
              }} />
            <View style={styles.timeRow}>
              <View style={styles.timeField}>
                <Field label="Hora de inicio" icon="🕒" placeholder="07:00" maxLength={5}
                  value={draft.startTime} onChangeText={(startTime) => patch({ startTime })} />
              </View>
              <View style={styles.timeField}>
                <Field label="Hora de fin" icon="🕕" placeholder="09:00" maxLength={5}
                  value={draft.endTime} onChangeText={(endTime) => patch({ endTime })} />
              </View>
            </View>
            <Text type="small" themeColor="textSecondary" style={styles.hint}>
              Formato de 24 horas (HH:MM). {SHIFTS.find((shift) => shift.id === draft.shift)?.range}
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Conductor y ayudantes</Text>

            <View style={styles.teamSummary}>
              <View style={styles.teamRow}>
                <View style={styles.teamAvatar}><Text style={styles.teamEmoji}>👤</Text></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text type="small" themeColor="textSecondary">Conductor responsable</Text>
                  <Text style={styles.teamValue} numberOfLines={1}>
                    {draft.driverName.trim() || 'Escribe el nombre del conductor'}
                  </Text>
                </View>
              </View>
              <View style={styles.teamRow}>
                <View style={styles.teamAvatar}><Text style={styles.teamEmoji}>🧑‍🤝‍🧑</Text></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text type="small" themeColor="textSecondary">
                    Ayudantes ({cleanHelpers(draft.helpers).length} de {MAX_HELPERS})
                  </Text>
                  <Text style={styles.teamValue} numberOfLines={2}>
                    {cleanHelpers(draft.helpers).join(' · ') || 'Aún no registraste ayudantes'}
                  </Text>
                </View>
              </View>
            </View>

            {drivers.length ? <>
              <Text type="small" themeColor="textSecondary">Conductores ya programados</Text>
              <Chips values={drivers} value={draft.driverName} onChange={(driverName) => patch({ driverName })} />
            </> : null}
            <Field label="Conductor responsable" icon="👤" placeholder="Nombre y apellido (puede quedar por asignar)"
              hint="Déjalo vacío hasta asignar el conductor."
              value={draft.driverName} onChangeText={(driverName) => patch({ driverName })} />
            <Field label="Nombre de la cuadrilla" icon="👥" placeholder="Ej. Cuadrilla A"
              value={draft.crew} onChangeText={(crew) => patch({ crew })} />

            <View style={styles.helpersBlock}>
              <View style={styles.helpersHead}>
                <Text type="smallBold">Ayudantes de la cuadrilla</Text>
                <Badge tone="gray">{cleanHelpers(draft.helpers).length}/{MAX_HELPERS}</Badge>
              </View>
              <Text type="small" themeColor="textSecondary" style={styles.hint}>
                Lo habitual son 3 ayudantes por camión. Puedes dejar casillas vacías o agregar hasta {MAX_HELPERS}.
              </Text>
              {draft.helpers.map((helper, index) => <View key={index} style={styles.helperRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Field label={`Ayudante ${index + 1}`} icon="🧑" placeholder="Nombre y apellido"
                    value={helper} onChangeText={(value) => setHelper(index, value)} maxLength={80} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ayudante ${index + 1}`}
                  hitSlop={6} onPress={() => removeHelper(index)} style={styles.helperRemove}>
                  <Text style={styles.helperRemoveText}>✕</Text>
                </Pressable>
              </View>)}
              {draft.helpers.length < MAX_HELPERS ? <AppButton compact variant="outline" icon="＋"
                title="Agregar otro ayudante" onPress={addHelper} /> : null}
            </View>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Notas para la cuadrilla</Text>
            <Field multiline placeholder="Indicaciones, punto de encuentro o restricciones del sector"
              value={draft.notes} onChangeText={(notes) => patch({ notes })} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Estado de la asignación</Text>
            <Chips values={['Activa', 'Inactiva']} value={draft.active ? 'Activa' : 'Inactiva'}
              onChange={(value) => patch({ active: value === 'Activa' })} />
          </View>
        </ScrollView>

        <View style={styles.modalFooter}>
          <AppButton title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Guardar cuadrilla'}
            loading={saving} onPress={() => void save()} />
          <AppButton variant="secondary" title="Cancelar" disabled={saving} onPress={() => setEditing(false)} />
        </View>
        </>}
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 },
  titleBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },

  // Selector de vista (Día / Semana / Listado)
  segment: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 16, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segmentItemActive: { backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  segmentText: { fontSize: 13, fontWeight: '700', color: UI.muted },
  segmentTextActive: { color: UI.primaryDark, fontWeight: '800' },

  // Vista diaria
  dayStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChip: {
    flexGrow: 1, flexBasis: 72, minWidth: 72, alignItems: 'center', gap: 1, paddingVertical: 9,
    borderRadius: 16, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border,
  },
  dayChipToday: { borderColor: UI.tintStrong, backgroundColor: UI.tint },
  dayChipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  dayChipText: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: UI.muted },
  dayChipTextOn: { color: '#FFFFFF' },
  dayChipCount: { fontSize: 11, lineHeight: 15, fontWeight: '700', color: '#8CA0B8' },

  shiftBlock: { gap: 10 },
  shiftHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  shiftIcon: { fontSize: 16, lineHeight: 22 },
  shiftRange: { marginLeft: 'auto' },

  crewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  crewCard: { flexGrow: 1, flexBasis: 320, gap: 10, borderLeftWidth: 4 },
  crewHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  crewAvatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  crewAvatarText: { fontSize: 19, lineHeight: 25 },
  crewName: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: UI.ink },
  crewMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border },
  metaText: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: UI.muted },
  crewFoot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },

  // Matriz semanal
  tableScroll: { borderRadius: 18, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.surface, overflow: 'hidden' },
  tableContent: { flexGrow: 1 },
  table: { minWidth: 210 + DAYS.length * 112 },
  tableRow: { flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderTopColor: UI.border },
  tableHead: { borderTopWidth: 0, backgroundColor: UI.input },
  crewCol: { width: 210, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  dayCol: { width: 112, padding: 6, gap: 4, borderLeftWidth: 1, borderLeftColor: UI.border, justifyContent: 'center' },
  dayColToday: { backgroundColor: UI.tint },
  headText: { fontSize: 12, lineHeight: 17, fontWeight: '800', color: UI.muted, textAlign: 'center' },
  headTextToday: { color: UI.primaryDark },
  crewCellAvatar: { width: 30, height: 30, borderRadius: 10, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  crewCellEmoji: { fontSize: 14, lineHeight: 19 },
  crewCellName: { fontSize: 13, lineHeight: 18, fontWeight: '800', color: UI.ink },
  crewCellDetail: { fontSize: 11, lineHeight: 15, color: UI.muted, fontWeight: '600' },
  cellChip: { backgroundColor: '#FFFFFF', borderRadius: 9, borderWidth: 1, borderColor: UI.border, borderLeftWidth: 3, paddingHorizontal: 6, paddingVertical: 4, gap: 1 },
  cellTime: { fontSize: 11, lineHeight: 15, fontWeight: '800', color: UI.ink },
  cellRoute: { fontSize: 10.5, lineHeight: 14, fontWeight: '600', color: UI.muted },
  cellEmpty: { fontSize: 13, lineHeight: 18, textAlign: 'center', color: '#B9C8DB' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },

  // Listado completo
  assignmentCard: { gap: 11, borderLeftWidth: 4 },
  inactiveCard: { opacity: 0.68 },
  assignmentHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  routeIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  routeEmoji: { fontSize: 21, lineHeight: 27 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaItem: { flexGrow: 1, flexBasis: 190, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 10 },
  metaIcon: { fontSize: 17, lineHeight: 23 },

  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayPill: { minWidth: 38, alignItems: 'center', backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  dayPillOn: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  dayText: { color: '#8CA0B8', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  dayTextOn: { color: UI.primaryDark },

  actionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  actionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' },
  confirmBox: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: UI.dangerTint, borderRadius: 14, padding: 10 },

  // Modal de creación / edición
  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 18, paddingBottom: 28, gap: 18 },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeIcon: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: UI.muted },
  formGroup: { gap: 9 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { fontSize: 11.5, lineHeight: 16 },
  teamSummary: { gap: 10, backgroundColor: UI.tint, borderWidth: 1, borderColor: UI.tintStrong, borderRadius: 16, padding: 12 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamAvatar: { width: 36, height: 36, borderRadius: 12, backgroundColor: UI.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  teamEmoji: { fontSize: 17, lineHeight: 23 },
  teamValue: { color: UI.ink, fontSize: 13.5, lineHeight: 19, fontWeight: '800' },
  helpersBlock: { gap: 9, marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.border },
  helpersHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  helperRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  helperRemove: { width: 40, height: 44, borderRadius: 14, backgroundColor: UI.dangerTint, alignItems: 'center', justifyContent: 'center' },
  helperRemoveText: { color: UI.danger, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  dayToggle: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  dayToggleOn: { backgroundColor: UI.primary, borderColor: UI.primary },
  dayToggleText: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  dayToggleTextOn: { color: '#FFFFFF' },
  timeRow: { flexDirection: 'row', gap: 10 },
  timeField: { flex: 1, minWidth: 0 },
  modalFooter: { padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: UI.border, backgroundColor: UI.surface },
  tracePreview: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  traceStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  traceActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  geoToggle: { color: UI.primaryDark, fontWeight: '800' },
  geoBox: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 10 },
  geoScroll: { maxHeight: 180 },
  geoText: { fontSize: 11.5, lineHeight: 17, color: '#3B4F68', fontFamily: 'monospace' },
  analyzing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  traceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
});

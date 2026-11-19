import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES } from '@/lib/georeferencing';
import {
  DAYS, SERVICE_TYPES, SHIFTS, ZONES,
  activeAssignments, deleteAssignment, draftFrom, emptyDraft, knownDrivers, loadAssignments,
  locationLabel, routeMeta, saveAssignment, serviceIcon, serviceShort, shiftLabel,
  sortAssignments, timeRange, validateDraft,
  type AssignmentDraft, type AssignmentSource, type DayId, type RouteAssignment,
} from '@/lib/route-assignments';

/**
 * Admin panel for Module 3. Lists the weekly programming and opens a modal to
 * create or edit an assignment: route, zone, service, days, shift, schedule and
 * the driver or crew responsible.
 */
export function RouteProgramming() {
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [source, setSource] = useState<AssignmentSource>('demo');
  const [loading, setLoading] = useState(true);
  const [zoneFilter, setZoneFilter] = useState('Todas');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AssignmentDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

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

  const openCreate = () => {
    setDraft(emptyDraft());
    setError('');
    setEditing(true);
  };

  const openEdit = (assignment: RouteAssignment) => {
    setDraft(draftFrom(assignment));
    setError('');
    setEditing(true);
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
        ? `Asignación guardada y sincronizada con Supabase: ${result.assignment.routeName} · ${result.assignment.zone}.`
        : 'Asignación guardada en este dispositivo. Aplica la migración SQL del Módulo 3 para sincronizarla con Supabase.');
    } catch {
      setError('No se pudo guardar la asignación. Inténtalo otra vez.');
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
        ? 'Asignación eliminada de este dispositivo y de Supabase.'
        : 'Asignación eliminada de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No se pudo eliminar la asignación. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const visible = assignments.filter((item) => zoneFilter === 'Todas' || item.zone === zoneFilter);
  const coveredZones = new Set(activeAssignments(assignments).map((item) => item.zone)).size;
  const drivers = knownDrivers(assignments);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Programación semanal</Badge>
        <Text type="subtitle">Asignación de tareas</Text>
        <Text type="small" themeColor="textSecondary">
          Distribuye rutas, cuadrillas, días y horarios de recolección en Pillcomarca.
        </Text>
      </View>
      <AppButton compact icon="＋" title="Nueva" onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source !== 'supabase' ? <Notice>La programación se guarda en este dispositivo. Para guardarla también en Supabase, inicia sesión con una cuenta administrativa registrada en Supabase y aplica la migración del Módulo 3.</Notice> : null}

    <View style={styles.stats}>
      <Stat value={activeAssignments(assignments).length} label="asignaciones activas" icon="🗓️" />
      <Stat value={coveredZones} label="zonas cubiertas" icon="📍" />
      <Stat value={assignments.filter((item) => item.service === 'reciclaje').length} label="rutas de reciclaje" icon="♻️" />
    </View>

    <SectionTitle action={<Badge tone="gray">{visible.length} programada(s)</Badge>}>Rutas programadas</SectionTitle>
    <Chips values={['Todas', ...ZONES]} value={zoneFilter} onChange={setZoneFilter} />

    {loading ? <ActivityIndicator color={UI.primary} /> : visible.length ? visible.map((item) => {
      const meta = routeMeta(item.routeId);
      return <Card key={item.id} style={[styles.assignmentCard, { borderLeftColor: meta.color }, !item.active && styles.inactiveCard]}>
        <View style={styles.assignmentHead}>
          <View style={[styles.routeIcon, { backgroundColor: `${meta.color}16` }]}>
            <Text style={styles.routeEmoji}>{serviceIcon(item.service)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text type="smallBold">{item.routeName} · {item.truck}</Text>
            <Text type="small" themeColor="textSecondary">{locationLabel(item)}</Text>
          </View>
          <Badge tone={item.service === 'reciclaje' ? 'blue' : 'green'}>{serviceShort(item.service)}</Badge>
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

        <View style={styles.actionRow}>
          {item.active ? <Badge tone="green" dot>Activa</Badge> : <Badge tone="gray">Inactiva</Badge>}
          <View style={styles.actionButtons}>
            <AppButton compact variant="secondary" title="Editar" disabled={!!deleting} onPress={() => openEdit(item)} />
            <AppButton compact variant="danger" title="Eliminar" loading={deleting === item.id} disabled={!!deleting} onPress={() => setConfirmId(item.id)} />
          </View>
        </View>

        {confirmId === item.id ? <View style={styles.confirmBox}>
          <Text type="small" style={{ flex: 1 }}>¿Eliminar esta asignación del cronograma?</Text>
          <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === item.id} onPress={() => void remove(item.id)} />
          <AppButton compact variant="secondary" title="Cancelar" disabled={!!deleting} onPress={() => setConfirmId(null)} />
        </View> : null}
      </Card>;
    }) : <EmptyState icon="🗓️" title="Sin rutas para esta zona" description="Cambia el filtro o crea una nueva asignación para la zona seleccionada." />}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Módulo 3</Badge>
              <Text type="title">{draft.id ? 'Editar asignación' : 'Nueva asignación'}</Text>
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
            <Chips values={DEMO_ROUTES.map((route) => route.name)} value={routeMeta(draft.routeId).name}
              onChange={(name) => {
                const match = DEMO_ROUTES.find((route) => route.name === name);
                if (match) patch({ routeId: match.id });
              }} />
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
            <Text type="smallBold" style={styles.formLabel}>Conductor o cuadrilla asignada</Text>
            {drivers.length ? <>
              <Text type="small" themeColor="textSecondary">Conductores ya programados</Text>
              <Chips values={drivers} value={draft.driverName} onChange={(driverName) => patch({ driverName })} />
            </> : null}
            <Field label="Conductor responsable" icon="👤" placeholder="Nombre y apellido"
              value={draft.driverName} onChangeText={(driverName) => patch({ driverName })} />
            <Field label="Cuadrilla de apoyo" icon="👥" placeholder="Ej. Cuadrilla municipal A"
              value={draft.crew} onChangeText={(crew) => patch({ crew })} />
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
          <AppButton title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Guardar asignación'}
            loading={saving} onPress={() => void save()} />
          <AppButton variant="secondary" title="Cancelar" disabled={saving} onPress={() => setEditing(false)} />
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stats: { flexDirection: 'row', gap: 8 },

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
  dayText: { color: '#93A89B', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  dayTextOn: { color: UI.primaryDark },

  actionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  actionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' },
  confirmBox: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: UI.dangerTint, borderRadius: 14, padding: 10 },

  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 18, paddingBottom: 28, gap: 18 },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeIcon: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: UI.muted },
  formGroup: { gap: 9 },
  formLabel: { color: '#446054', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { fontSize: 11.5, lineHeight: 16 },
  dayToggle: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  dayToggleOn: { backgroundColor: UI.primary, borderColor: UI.primary },
  dayToggleText: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '700' },
  dayToggleTextOn: { color: '#FFFFFF' },
  timeRow: { flexDirection: 'row', gap: 10 },
  timeField: { flex: 1, minWidth: 0 },
  modalFooter: { padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: UI.border, backgroundColor: UI.surface },
});

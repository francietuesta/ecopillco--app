import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { CollectionMap } from '@/components/collection-map';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { PILLCO, type Coordinate } from '@/lib/georeferencing';
import {
  DEMO_RECYCLING_POINTS, RECYCLING_TYPES, deleteRecyclingPoint, loadRecyclingPoints,
  recyclingPointCoordinate, recyclingTypeMeta, saveRecyclingPoint, setRecyclingPointActive,
  validateRecyclingPoint, type RecyclingPoint, type RecyclingPointDraft, type RecyclingPointType,
} from '@/lib/recycling-points';

type Draft = {
  id?: string;
  nombre: string;
  tipo: RecyclingPointType;
  sector: string;
  horario: string;
  descripcion: string;
  activo: boolean;
};

const EMPTY_DRAFT: Draft = {
  nombre: '',
  tipo: 'reciclaje',
  sector: '',
  horario: '',
  descripcion: '',
  activo: true,
};

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

export function RecyclingPointsManager() {
  const [points, setPoints] = useState<RecyclingPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'supabase' | 'local' | 'demo'>('demo');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [selected, setSelected] = useState<Coordinate | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await loadRecyclingPoints();
      setPoints(rows);
      setSource(rows === DEMO_RECYCLING_POINTS ? 'demo' : 'supabase');
    } catch {
      setError('No pudimos cargar los puntos de reciclaje. Se muestran los puntos de referencia.');
      setPoints(DEMO_RECYCLING_POINTS);
      setSource('demo');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void loadRecyclingPoints()
      .then((rows) => {
        if (!active) return;
        setPoints(rows);
      })
      .catch(() => {
        if (!active) return;
        setPoints(DEMO_RECYCLING_POINTS);
        setError('No pudimos cargar los puntos de reciclaje. Se muestran los puntos de referencia.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const patch = (values: Partial<Draft>) => setDraft((current) => ({ ...current, ...values }));

  const openCreate = () => {
    setDraft(EMPTY_DRAFT);
    setSelected(null);
    setError('');
    setNotice('');
    setEditing(true);
  };

  const openEdit = (point: RecyclingPoint) => {
    setDraft({
      id: point.id,
      nombre: point.nombre,
      tipo: point.tipo,
      sector: point.sector,
      horario: point.horario,
      descripcion: point.descripcion,
      activo: point.activo,
    });
    setSelected(recyclingPointCoordinate(point));
    setError('');
    setNotice('');
    setEditing(true);
  };

  const save = async () => {
    if (saving) return;
    if (!selected) { setError('Marca el punto en el mapa antes de guardar.'); return; }
    const payload: RecyclingPointDraft = {
      ...draft,
      latitude: selected.latitude,
      longitude: selected.longitude,
    };
    const problem = validateRecyclingPoint(payload);
    if (problem) { setError(problem); return; }

    setSaving(true); setError(''); setNotice('');
    try {
      const result = await saveRecyclingPoint(payload, points);
      setPoints((current) => [result.point, ...current.filter((item) => item.id !== result.point.id)]);
      setEditing(false);
      setNotice(result.synced
        ? `Punto "${result.point.nombre}" guardado y sincronizado con Supabase.`
        : `Punto "${result.point.nombre}" guardado en este dispositivo. Aplica la migración 202611290003 para compartirlo.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar el punto.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (point: RecyclingPoint) => {
    if (busy) return;
    setBusy(point.id); setError(''); setNotice('');
    try {
      const result = await setRecyclingPointActive(point.id, !point.activo, points);
      setPoints(result.points);
      setNotice(`Punto ${point.activo ? 'desactivado' : 'reactivado'}.`);
    } catch {
      setError('No pudimos cambiar el estado del punto.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (point: RecyclingPoint) => {
    if (busy) return;
    setBusy(point.id); setError(''); setNotice('');
    try {
      const result = await deleteRecyclingPoint(point.id, points);
      setPoints(result.points);
      setConfirmId(null);
      setNotice('Punto eliminado.');
    } catch {
      setError('No pudimos eliminar el punto.');
    } finally {
      setBusy(null);
    }
  };

  const active = points.filter((point) => point.activo).length;

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <Badge tone="green" dot>Módulo 1 · red de acopio</Badge>
        <Text type="subtitle">Puntos de reciclaje</Text>
        <Text type="small" themeColor="textSecondary">
          Registra los puntos que verán los vecinos en el mapa. Toca el mapa para ubicar el punto.
        </Text>
      </View>
      <AppButton compact title="Nuevo punto" onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}
    {source !== 'supabase' ? <Notice>
      Los puntos se guardan en este dispositivo. Aplica la migración 202611290003 y usa una cuenta administrativa real para compartirlos con todos los vecinos.
    </Notice> : <Notice success>Conectado a Supabase: los puntos activos se publican en el mapa de la comunidad.</Notice>}

    <View style={styles.stats}>
      <Stat value={points.length} label="puntos registrados" icon="📍" />
      <Stat value={active} label="activos en el mapa" icon="✅" />
      <Stat value={points.length - active} label="desactivados" icon="⏸" />
    </View>

    <SectionTitle action={<Badge tone="gray">{points.length} punto(s)</Badge>}>Puntos del distrito</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} />
      : points.length ? points.map((point) => {
        const meta = recyclingTypeMeta(point.tipo);
        return <Card key={point.id} style={styles.pointCard}>
          <View style={styles.pointHead}>
            <View style={styles.typeIcon}><Text style={styles.typeEmoji}>{meta.icon}</Text></View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.badges}>
                <Badge tone={meta.tone}>{meta.label}</Badge>
                <Badge tone={point.activo ? 'green' : 'gray'} dot>{point.activo ? 'Activo' : 'Inactivo'}</Badge>
              </View>
              <Text type="smallBold" numberOfLines={2}>{point.nombre}</Text>
              <Text type="small" themeColor="textSecondary" numberOfLines={1}>
                {[point.sector, point.horario].filter(Boolean).join(' · ') || 'Sin sector ni horario'}
              </Text>
            </View>
          </View>
          {point.descripcion ? <Text type="small" themeColor="textSecondary">{point.descripcion}</Text> : null}
          <View style={styles.meta}>
            <Text type="small" themeColor="textSecondary">📍 {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}</Text>
            <Text type="small" themeColor="textSecondary">Actualizado: {dateLabel(point.updatedAt)}</Text>
          </View>
          <View style={styles.actions}>
            <AppButton compact variant="secondary" title="Editar" disabled={!!busy} onPress={() => openEdit(point)} />
            <AppButton compact variant={point.activo ? 'secondary' : 'primary'} title={point.activo ? 'Desactivar' : 'Reactivar'}
              loading={busy === point.id} onPress={() => void toggleActive(point)} />
            <AppButton compact variant="danger" title="Eliminar" disabled={!!busy} onPress={() => setConfirmId(point.id)} />
          </View>
          {confirmId === point.id ? <View style={styles.confirm}>
            <Text type="small" style={{ flex: 1 }}>¿Eliminar este punto del mapa?</Text>
            <AppButton compact variant="danger" title="Sí, eliminar" loading={busy === point.id} onPress={() => void remove(point)} />
            <AppButton compact variant="secondary" title="Cancelar" onPress={() => setConfirmId(null)} />
          </View> : null}
        </Card>;
      }) : <EmptyState icon="📍" title="Sin puntos registrados" description="Crea el primer punto de reciclaje para que aparezca en el mapa." />}

    <AppButton secondary title="Actualizar puntos" loading={loading} onPress={() => void reload()} />

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modal} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Punto de reciclaje</Badge>
              <Text type="title">{draft.id ? 'Editar punto' : 'Nuevo punto'}</Text>
              <Text type="small" themeColor="textSecondary">Completa los datos y marca la ubicación exacta en el mapa.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar formulario" disabled={saving}
              onPress={() => setEditing(false)} style={styles.close}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <Field label="Nombre del punto" value={draft.nombre} maxLength={120}
            placeholder="Ej. Punto de acopio Av. Universitaria"
            onChangeText={(nombre) => patch({ nombre })} />

          <View style={styles.formGroup}>
            <Text type="smallBold">Tipo de punto</Text>
            <Chips values={RECYCLING_TYPES.map((item) => item.label)} value={recyclingTypeMeta(draft.tipo).label}
              onChange={(label) => {
                const next = RECYCLING_TYPES.find((item) => item.label === label);
                if (next) patch({ tipo: next.id });
              }} />
          </View>

          <Field label="Sector o zona" value={draft.sector} maxLength={120}
            placeholder="Ej. Pillcomarca centro" onChangeText={(sector) => patch({ sector })} />
          <Field label="Horario de atención" value={draft.horario} maxLength={160}
            placeholder="Ej. Lunes a sábado, 07:00–13:00" onChangeText={(horario) => patch({ horario })} />
          <Field label="Descripción" multiline value={draft.descripcion} maxLength={500}
            placeholder="Materiales que recibe, referencia o indicaciones"
            onChangeText={(descripcion) => patch({ descripcion })} />

          <View style={styles.formGroup}>
            <Text type="smallBold">Ubicación en el mapa</Text>
            <Text type="small" themeColor="textSecondary">
              {selected ? `Punto marcado: ${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}` : 'Toca el mapa para marcar el punto.'}
            </Text>
            <View style={styles.mapWrap}>
              <CollectionMap height={250} selected={selected} onSelect={setSelected}
                markers={selected ? [{ id: 'nuevo-punto', title: draft.nombre || 'Nuevo punto', kind: 'recycling', coordinate: selected }] : []}
                viewportKey={`puntos-${draft.id || 'nuevo'}`} />
            </View>
            <AppButton compact variant="outline" title="Centrar en Pillcomarca"
              onPress={() => setSelected(PILLCO)} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold">Estado</Text>
            <Chips values={['Activo', 'Inactivo']} value={draft.activo ? 'Activo' : 'Inactivo'}
              onChange={(value) => patch({ activo: value === 'Activo' })} />
          </View>
        </ScrollView>
        <View style={styles.modalFooter}>
          <AppButton title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Guardar punto'}
            loading={saving} onPress={() => void save()} />
          <AppButton variant="secondary" title="Cancelar" disabled={saving} onPress={() => setEditing(false)} />
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pointCard: { gap: 10 },
  pointHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  typeIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  typeEmoji: { fontSize: 22, lineHeight: 28 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  meta: { gap: 3, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 12, padding: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  confirm: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, backgroundColor: UI.dangerTint, borderRadius: 12, padding: 10 },
  modal: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 18, paddingBottom: 28, gap: 16 },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 42, height: 42, borderRadius: 21, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: UI.muted },
  formGroup: { gap: 8 },
  mapWrap: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: UI.border },
  modalFooter: { padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1, borderTopColor: UI.border, backgroundColor: UI.surface },
});

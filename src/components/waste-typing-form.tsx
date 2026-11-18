import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { assignedDemoRoute } from '@/lib/georeferencing';
import {
  MATERIAL_STATES, MATERIAL_TYPES, formatKg, materialColor, saveWasteTyping, stateLabel, stateTone,
  type MaterialState, type MaterialType,
} from '@/lib/waste-typing';
import { useSession } from '@/lib/session';

type Props = {
  onSaved?: (result: { synced: boolean; totalKg: number; items: number; tipificacionId: string }) => void;
  onCancel?: () => void;
};

type Draft = { kg: string; state: MaterialState };

const EMPTY_DRAFT: Draft = { kg: '', state: 'limpio_seco' };

export function WasteTypingForm({ onSaved, onCancel }: Props) {
  const { profile } = useSession();
  const route = assignedDemoRoute(profile?.id || '');
  const [sector, setSector] = useState(route.sector);
  const [observation, setObservation] = useState('');
  const [selected, setSelected] = useState<MaterialType[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<MaterialType, Draft>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const detail = useMemo(() => selected.map((material) => {
    const type = MATERIAL_TYPES.find((item) => item.id === material)!;
    const draft = drafts[material] || EMPTY_DRAFT;
    const parsed = Number(draft.kg.replace(',', '.'));
    const kg = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    return { type, kg, state: draft.state, valid: kg > 0 && kg <= 100000 };
  }), [selected, drafts]);

  const totalKg = detail.reduce((sum, item) => sum + (item.valid ? item.kg : 0), 0);
  const selectedCount = detail.length;
  const invalidCount = detail.filter((item) => !item.valid).length;

  const toggleMaterial = (id: MaterialType) => {
    if (busy) return;
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    setDrafts((current) => current[id] ? current : { ...current, [id]: { ...EMPTY_DRAFT } });
    setError('');
    setStatus('');
  };

  const updateDraft = (id: MaterialType, patch: Partial<Draft>) => {
    setDrafts((current) => ({ ...current, [id]: { ...(current[id] || EMPTY_DRAFT), ...patch } }));
    setError('');
    setStatus('');
  };

  const submit = async () => {
    if (busy) return;
    if (!detail.length) { setError('Selecciona al menos un tipo de residuo aprovechable.'); return; }
    if (!sector.trim()) { setError('Indica el sector o la parada donde realizaste la tipificación.'); return; }
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    const invalid = detail.find((item) => !item.valid);
    if (invalid) {
      setError(`Completa un peso válido para ${invalid.type.label}. Debe ser mayor a 0 kg y máximo 100 000 kg.`);
      return;
    }

    const items = detail.map((item) => ({
      material: item.type.id,
      kg: Math.round(item.kg * 100) / 100,
      state: item.state,
    }));
    const savedTotal = totalKg;

    setBusy(true); setError(''); setStatus('');
    try {
      const result = await saveWasteTyping({
        conductor_id: profile.id,
        conductor_nombre: profile.name,
        ruta_id: route.id,
        sector: sector.trim(),
        observacion: observation.trim(),
        items,
      });
      setStatus(result.synced
        ? `✓ Tipificación guardada en Supabase: ${items.length} categoría(s) y ${formatKg(savedTotal)} kg.`
        : `✓ Tipificación guardada en este dispositivo: ${items.length} categoría(s) y ${formatKg(savedTotal)} kg. Se sincronizará cuando la tabla registros_residuos y la conexión estén disponibles.`);
      setSelected([]);
      setDrafts({});
      setObservation('');
      onSaved?.({ synced: result.synced, totalKg: savedTotal, items: items.length, tipificacionId: result.tipificacionId });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar la tipificación. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  };

  return <>
    <Card>
      <View style={styles.heading}>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone="green">Conductor / Cuadrilla</Badge>
          <Text type="subtitle">Tipificación de Residuos</Text>
          <Text type="small" themeColor="textSecondary">{route.name} · {route.truck}</Text>
        </View>
        {onCancel ? <Pressable accessibilityRole="button" accessibilityLabel="Cerrar tipificación"
          onPress={onCancel} hitSlop={8} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable> : null}
      </View>

      <Field label="Sector o parada" placeholder="Sector o zona de recolección" value={sector}
        onChangeText={(value) => { setSector(value); setStatus(''); setError(''); }} editable={!busy} maxLength={120} />

      <Text type="smallBold">1. Selecciona los tipos de residuo</Text>
      <Text type="small" themeColor="textSecondary">Puedes elegir varios materiales en la misma parada.</Text>
      <View accessibilityLabel="Categorías de residuo sólido aprovechable" style={styles.grid}>
        {MATERIAL_TYPES.map((type) => {
          const active = selected.includes(type.id);
          return <Pressable key={type.id} accessibilityRole="checkbox" accessibilityState={{ checked: active }}
            aria-checked={active} accessibilityLabel={`${type.label}, ${type.detail}`} disabled={busy}
            onPress={() => toggleMaterial(type.id)}
            style={({ pressed }) => [styles.material, active && styles.materialActive, pressed && { opacity: 0.75 }]}>
            {active ? <View style={styles.check}><Text style={styles.checkText}>✓</Text></View> : null}
            <View style={[styles.materialIconWrap, { backgroundColor: active ? `${type.color}18` : '#F3F4F6' }]}>
              <Text style={[styles.materialIcon, { color: active ? type.color : UI.muted }]}>{type.icon}</Text>
            </View>
            <Text type="smallBold" style={{ textAlign: 'center', color: active ? UI.ink : UI.muted }}>{type.label}</Text>
            <Text style={[styles.materialDetail, { color: active ? 'UI.primaryDark' : UI.muted }]}>{type.detail}</Text>
          </Pressable>;
        })}
      </View>
    </Card>

    {selectedCount ? <Card>
      <Text type="smallBold">2. Registro detallado por ítem</Text>
      <Text type="small" themeColor="textSecondary">Indica el peso estimado y el estado de cada material seleccionado.</Text>
      {detail.map((item, index) => <View key={item.type.id} style={[styles.item, index > 0 && styles.itemDivider]}>
        <View style={styles.itemHead}>
          <View style={[styles.itemIcon, { backgroundColor: `${item.type.color}18` }]}>
            <Text style={{ color: item.type.color, fontSize: 22, lineHeight: 28 }}>{item.type.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="subtitle">{item.type.label}</Text>
            <Text type="small" themeColor="textSecondary">{item.type.detail}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${item.type.label}`}
            disabled={busy} onPress={() => toggleMaterial(item.type.id)} hitSlop={8}>
            <Text type="smallBold" style={{ color: UI.danger }}>Quitar</Text>
          </Pressable>
        </View>

        <Field label="Cantidad / peso estimado (kg)" placeholder="Ej. 12,5" keyboardType="decimal-pad"
          value={drafts[item.type.id]?.kg || ''} maxLength={9} editable={!busy}
          accessibilityLabel={`${item.type.label}: peso estimado en kilogramos`}
          onChangeText={(value) => updateDraft(item.type.id, { kg: value })} />

        <Text type="smallBold">Estado del material</Text>
        <View style={styles.stateRow}>
          {MATERIAL_STATES.map((state) => {
            const active = item.state === state.id;
            return <Pressable key={state.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
              aria-checked={active} disabled={busy} onPress={() => updateDraft(item.type.id, { state: state.id })}
              style={({ pressed }) => [styles.state, active && stateColors[state.id].active, pressed && { opacity: 0.75 }]}>
              <Text style={[styles.stateText, active && { color: stateColors[state.id].text }]}>
                {state.icon} {state.label}
              </Text>
            </Pressable>;
          })}
        </View>
      </View>)}

      <Field label="Observación de la parada (opcional)" placeholder="Detalles de la clasificación, procedencia o incidencias…"
        multiline maxLength={600} value={observation} editable={!busy} onChangeText={setObservation} />
    </Card> : null}

    <Card>
      <View style={styles.summaryHeading}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">3. Resumen y confirmación</Text>
          <Text type="small" themeColor="textSecondary">
            {selectedCount ? `${selectedCount} categoría(s) seleccionada(s)` : 'Aún no hay materiales seleccionados'}
          </Text>
        </View>
        <Badge tone={selectedCount && !invalidCount ? 'green' : 'gray'}>
          {selectedCount && !invalidCount ? 'Listo' : 'Pendiente'}
        </Badge>
      </View>

      {selectedCount ? <>
        {detail.map((item) => <View key={item.type.id} style={styles.summaryRow}>
          <Text style={[styles.summaryIcon, { color: materialColor(item.type.id) }]}>{item.type.icon}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text type="smallBold">{item.type.label}</Text>
            <Text type="small" themeColor="textSecondary">{item.type.detail}</Text>
          </View>
          <Badge tone={stateTone(item.state)}>{stateLabel(item.state)}</Badge>
          <Text type="smallBold" style={styles.summaryKg}>
            {item.valid ? `${formatKg(item.kg)} kg` : '— kg'}
          </Text>
        </View>)}

        <View style={styles.totalRow}>
          <View style={{ flex: 1 }}>
            <Text type="smallBold">Total estimado de la parada</Text>
            <Text type="small" themeColor="textSecondary">{selectedCount} tipo(s) de material aprovechable</Text>
          </View>
          <Text style={styles.totalValue}>{formatKg(totalKg)} kg</Text>
        </View>

        {invalidCount ? <Notice error>Completa el peso estimado de {invalidCount} categoría(s) para guardar la tipificación.</Notice> : null}
      </> : <Notice>Selecciona una o varias categorías en el paso 1 para ver el desglose por material.</Notice>}

      {error ? <Notice error>{error}</Notice> : null}
      {status ? <Notice>{status}</Notice> : null}
      <AppButton title="Guardar Tipificación" loading={busy} disabled={!selectedCount}
        onPress={() => void submit()} />
      <Text type="small" style={styles.help}>
        Se guarda una fila detallada por material en Supabase (<Text type="smallBold">registros_residuos</Text>).
        Si la tabla o la conexión no están disponibles, el registro queda pendiente en este dispositivo.
      </Text>
    </Card>
  </>;
}

const stateColors: Record<MaterialState, { active: { borderColor: string; backgroundColor: string }; text: string }> = {
  limpio_seco: { active: { borderColor: UI.primary, backgroundColor: UI.tint }, text: 'UI.primaryDark' },
  mezclado: { active: { borderColor: UI.amber, backgroundColor: '#FFFBEB' }, text: UI.amber },
  contaminado: { active: { borderColor: UI.danger, backgroundColor: UI.dangerTint }, text: UI.danger },
};

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  material: { flexGrow: 1, flexBasis: '30%', minHeight: 104, borderWidth: 1.5, borderColor: UI.border, borderRadius: 16, padding: 12, alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: UI.surface },
  materialActive: { borderColor: UI.primary, backgroundColor: UI.tint },
  materialIconWrap: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  materialIcon: { fontSize: 25, lineHeight: 30 },
  materialDetail: { fontSize: 11, lineHeight: 15, textAlign: 'center', fontWeight: '600' },
  check: { position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderRadius: 9, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  checkText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '800' },
  item: { gap: 10 },
  itemDivider: { borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 14 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  state: { flexGrow: 1, flexBasis: '30%', minHeight: 44, borderRadius: 12, borderWidth: 1.2, borderColor: UI.border, backgroundColor: 'UI.input', paddingHorizontal: 8, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  stateText: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: UI.muted, textAlign: 'center' },
  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  summaryIcon: { fontSize: 21, lineHeight: 26, width: 24, textAlign: 'center' },
  summaryKg: { minWidth: 62, textAlign: 'right' },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 12, marginTop: 2 },
  totalValue: { fontSize: 25, lineHeight: 32, fontWeight: '800', color: 'UI.primaryDark', letterSpacing: -0.5 },
  help: { color: UI.muted, fontSize: 11, lineHeight: 16 },
});

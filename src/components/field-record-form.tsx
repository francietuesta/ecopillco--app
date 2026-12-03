import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { CitizenDniPicker } from '@/components/citizen-dni-picker';
import { UI } from '@/constants/theme';
import { assignedDemoRoute } from '@/lib/georeferencing';
import { WASTE_TYPES, formatKg, saveFieldRecord, type WasteType } from '@/lib/field-records';
import type { SegregationCode } from '@/lib/segregation';
import { useSession } from '@/lib/session';

type Props = {
  onSaved?: (result: { synced: boolean }) => void;
  onCancel?: () => void;
};

type AssignedMaterial = { id: string; waste: WasteType; kg: number };

function parseWeight(value: string): number | null {
  if (!value.trim()) return null;
  const kg = Number(value.replace(',', '.'));
  return Number.isFinite(kg) && kg > 0 && kg <= 100000 ? Math.round(kg * 100) / 100 : null;
}

function mergeAssignment(list: AssignedMaterial[], waste: WasteType, kg: number): AssignedMaterial[] {
  if (!list.some((item) => item.waste === waste)) {
    return [...list, { id: `${waste}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, waste, kg }];
  }
  return list.map((item) => item.waste === waste
    ? { ...item, kg: Math.round((item.kg + kg) * 100) / 100 }
    : item);
}

export function FieldRecordForm({ onSaved, onCancel }: Props) {
  const { profile } = useSession();
  const route = assignedDemoRoute(profile?.id || '');
  const [citizen, setCitizen] = useState<SegregationCode | null>(null);
  const [citizenKey, setCitizenKey] = useState(0);
  const [waste, setWaste] = useState<WasteType>('plastico');
  const [weight, setWeight] = useState('');
  const [items, setItems] = useState<AssignedMaterial[]>([]);
  const [sector, setSector] = useState(route.sector);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const changeCitizen = (entry: SegregationCode | null) => {
    setCitizen(entry);
    if (entry?.sector) setSector(entry.sector);
    setError('');
    setStatus('');
  };

  const addAssignment = () => {
    if (busy) return;
    const kg = parseWeight(weight);
    if (kg === null) { setError('Ingresa un peso válido en kilogramos, mayor a cero, para continuar asignando.'); return; }
    setItems((current) => mergeAssignment(current, waste, kg));
    setWeight('');
    setError('');
    setStatus('');
  };

  const removeAssignment = (id: string) => {
    if (busy) return;
    setItems((current) => current.filter((item) => item.id !== id));
    setStatus('');
  };

  const submit = async () => {
    if (busy) return;
    if (!citizen) { setError('Escanea o escribe el DNI del ciudadano para asociar la recolección.'); return; }
    const pendingKg = parseWeight(weight);
    if (weight.trim() && pendingKg === null) { setError('Ingresa un peso válido en kilogramos, mayor a cero.'); return; }
    let finalItems = pendingKg === null ? items : mergeAssignment(items, waste, pendingKg);
    if (!finalItems.length) { setError('Agrega al menos un material aprovechable con su peso.'); return; }
    if (!sector.trim()) { setError('Indica el sector donde realizaste la recolección.'); return; }
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    finalItems = [...finalItems];
    const totalKg = Math.round(finalItems.reduce((sum, item) => sum + item.kg, 0) * 100) / 100;
    setBusy(true); setError(''); setStatus('');
    try {
      const citizenName = citizen.titular || 'Ciudadano';
      const citizenDni = citizen.dni || citizen.codigo;
      const docLabel = citizen.dni ? 'DNI' : 'código';
      let syncedCount = 0;
      for (const item of finalItems) {
        const result = await saveFieldRecord({
          conductor_id: profile.id,
          conductor_nombre: profile.name,
          ruta_id: route.id,
          sector: sector.trim(),
          ciudadano_nombre: citizenName,
          ciudadano_dni: citizenDni,
          tipo_residuo: item.waste,
          kg: item.kg,
          incidencia: 'normal',
          observacion: '',
          evidencia_url: null,
        });
        if (result.synced) syncedCount += 1;
      }
      const detail = `${finalItems.length} material(es) · ${formatKg(totalKg)} kg`;
      setStatus(syncedCount === finalItems.length
        ? `✓ ${detail} registrados en Supabase para ${citizenName} (${docLabel} ${citizenDni}).`
        : syncedCount > 0
          ? `✓ ${syncedCount} de ${finalItems.length} material(es) registrados para ${citizenName}. El resto quedó pendiente en este dispositivo.`
          : `✓ ${detail} guardados en este dispositivo para ${citizenName} (${docLabel} ${citizenDni}). Se sincronizarán cuando la tabla y la conexión estén disponibles.`);
      setItems([]);
      setWeight('');
      setCitizen(null);
      setCitizenKey((value) => value + 1);
      setSector(route.sector);
      onSaved?.({ synced: syncedCount === finalItems.length });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar el registro. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  };

  return <Card>
    <View style={styles.heading}>
      <View style={{ flex: 1, gap: 4 }}>
        <Badge tone="green">Módulo 2 · Conductor</Badge>
        <Text type="subtitle">Registro Operativo en Campo</Text>
        <Text type="small" themeColor="textSecondary">{route.name} · {route.truck} · {route.sector}</Text>
      </View>
      {onCancel ? <Pressable accessibilityRole="button" accessibilityLabel="Cerrar registro operativo"
        onPress={onCancel} hitSlop={8} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable> : null}
    </View>

    <Text type="smallBold">1. Ciudadano atendido</Text>
    <CitizenDniPicker key={citizenKey} value={citizen} onChange={changeCitizen} disabled={busy} />

    <Text type="smallBold">2. Tipificación del material aprovechable</Text>
    <Text type="small" themeColor="textSecondary">
      Elige el material y registra su peso. Si en la misma vivienda hay más materiales para separar,
      usa «Continuar asignando» y agrega el siguiente. Guarda recién cuando hayas terminado.
    </Text>
    <View accessibilityRole="radiogroup" style={styles.wasteGrid}>
      {WASTE_TYPES.map((type) => {
        const active = waste === type.id;
        return <Pressable key={type.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
          aria-checked={active} disabled={busy} onPress={() => { setWaste(type.id); setStatus(''); }}
          style={({ pressed }) => [styles.waste, active && { borderColor: type.color, backgroundColor: `${type.color}12` }, pressed && { opacity: 0.75 }]}>
          <Text style={[styles.wasteIcon, { color: active ? type.color : UI.muted }]}>{type.icon}</Text>
          <Text type="smallBold" style={{ color: active ? UI.ink : UI.muted, textAlign: 'center' }}>{type.label}</Text>
        </Pressable>;
      })}
    </View>

    <Text type="smallBold">3. Sector y peso recolectado</Text>
    <Field label="Sector de recolección" placeholder="Sector o zona" value={sector} onChangeText={setSector} editable={!busy} maxLength={120} />
    <Field label={`Peso de ${WASTE_TYPES.find((type) => type.id === waste)?.label.toLowerCase() || 'material'} (kg)`}
      placeholder="Ej. 125,5" keyboardType="decimal-pad" value={weight}
      onChangeText={(value) => { setWeight(value); setStatus(''); }} editable={!busy} />

    <AppButton variant="secondary" icon="＋" title="Continuar asignando" onPress={addAssignment}
      disabled={busy || !weight.trim()} />

    {items.length ? <View style={styles.assignedBox}>
      <View style={styles.assignedHead}>
        <Text type="smallBold">Materiales asignados</Text>
        <Badge tone="green">{items.length}</Badge>
      </View>
      {items.map((item) => {
        const type = WASTE_TYPES.find((current) => current.id === item.waste) || WASTE_TYPES[0];
        return <View key={item.id} style={styles.assignedRow}>
          <Text style={[styles.assignedIcon, { color: type.color }]}>{type.icon}</Text>
          <Text type="smallBold" style={{ flex: 1 }}>{type.label}</Text>
          <Text type="smallBold">{formatKg(item.kg)} kg</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${type.label}`} disabled={busy}
            onPress={() => removeAssignment(item.id)} hitSlop={8}>
            <Text type="smallBold" style={styles.remove}>Quitar</Text>
          </Pressable>
        </View>;
      })}
      <View style={styles.totalRow}>
        <Text type="smallBold">Total</Text>
        <Text type="smallBold">{formatKg(items.reduce((sum, item) => sum + item.kg, 0))} kg</Text>
      </View>
    </View> : null}

    {error ? <Notice error>{error}</Notice> : null}
    {status ? <Notice>{status}</Notice> : null}
    <AppButton title="Guardar registro operativo  →" loading={busy} disabled={!citizen} onPress={() => void submit()} />
    <Text type="small" style={styles.help}>Al guardar se envían todos los materiales asignados de esta vivienda. Si la tabla o la conexión no están disponibles, quedan pendientes en este dispositivo y se reintentan automáticamente.</Text>
  </Card>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  wasteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  waste: { flexGrow: 1, flexBasis: '30%', minHeight: 76, borderWidth: 1.5, borderColor: UI.border, borderRadius: 14, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'UI.input' },
  wasteIcon: { fontSize: 26, lineHeight: 30 },
  assignedBox: { gap: 8, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 10 },
  assignedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  assignedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 6 },
  assignedIcon: { fontSize: 18, lineHeight: 22, width: 22, textAlign: 'center' },
  remove: { color: UI.danger, fontSize: 12, lineHeight: 16 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 8 },
  help: { color: UI.muted, fontSize: 11, lineHeight: 16 },
});

import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { assignedDemoRoute } from '@/lib/georeferencing';
import {
  INCIDENCES, WASTE_TYPES, formatKg, saveFieldRecord, uploadEvidence,
  type IncidenceType, type WasteType,
} from '@/lib/field-records';
import { useSession } from '@/lib/session';

type Props = {
  onSaved?: (result: { synced: boolean }) => void;
  onCancel?: () => void;
};

export function FieldRecordForm({ onSaved, onCancel }: Props) {
  const { profile } = useSession();
  const route = assignedDemoRoute(profile?.id || '');
  const [waste, setWaste] = useState<WasteType>('plastico');
  const [weight, setWeight] = useState('');
  const [sector, setSector] = useState(route.sector);
  const [incidence, setIncidence] = useState<IncidenceType>('normal');
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const pickEvidence = async (source: 'camera' | 'library') => {
    if (picking || busy) return;
    setPicking(true); setError(''); setStatus('');
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a la cámara para adjuntar la evidencia.');
        const result = await ImagePicker.launchCameraAsync({ quality: 0.45, allowsEditing: true, aspect: [4, 3] });
        if (!result.canceled && result.assets?.[0]) setEvidence(result.assets[0].uri);
      } else {
        // On web the browser opens its own file picker; no permission dialog is needed.
        if (Platform.OS !== 'web') {
          const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!permission.granted) throw new Error('Permite el acceso a tus fotos para adjuntar la evidencia.');
        }
        const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'] });
        if (!result.canceled && result.assets?.[0]) setEvidence(result.assets[0].uri);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (busy || picking) return;
    const kg = Number(weight.replace(',', '.'));
    if (!sector.trim()) { setError('Indica el sector donde realizaste la recolección.'); return; }
    if (!Number.isFinite(kg) || kg <= 0 || kg > 100000) { setError('Ingresa un peso válido en kilogramos, mayor a cero.'); return; }
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    setBusy(true); setError(''); setStatus('');
    try {
      const evidenceUrl = evidence ? await uploadEvidence(evidence, profile.id) : null;
      const result = await saveFieldRecord({
        conductor_id: profile.id,
        conductor_nombre: profile.name,
        ruta_id: route.id,
        sector: sector.trim(),
        tipo_residuo: waste,
        kg: Math.round(kg * 100) / 100,
        incidencia: incidence,
        observacion: observation.trim(),
        evidencia_url: evidenceUrl,
      });
      const photoWarning = evidence && !evidenceUrl
        ? ' La foto no se pudo subir; el registro se guardó sin evidencia (revisa el bucket de evidencias).'
        : '';
      setStatus(result.synced
        ? `✓ ${formatKg(kg)} kg registrados en Supabase.${photoWarning}`
        : `✓ Registro guardado en este dispositivo. Se sincronizará cuando la tabla y la conexión estén disponibles.${photoWarning}`);
      setWeight(''); setObservation(''); setIncidence('normal'); setEvidence(null);
      onSaved?.({ synced: result.synced });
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

    <Text type="smallBold">1. Tipificación del material aprovechable</Text>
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

    <Field label="Sector de recolección" placeholder="Sector o zona" value={sector} onChangeText={setSector} editable={!busy} maxLength={120} />
    <Field label="Peso recolectado (kg)" placeholder="Ej. 125,5" keyboardType="decimal-pad" value={weight}
      onChangeText={(value) => { setWeight(value); setStatus(''); }} editable={!busy} />

    <Text type="smallBold">2. Estado o incidencia de la jornada</Text>
    <View accessibilityRole="radiogroup" style={styles.incidenceGrid}>
      {INCIDENCES.map((item) => {
        const active = incidence === item.id;
        return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
          aria-checked={active} disabled={busy} onPress={() => { setIncidence(item.id); setStatus(''); }}
          style={({ pressed }) => [styles.incidence, active && styles.incidenceActive, pressed && { opacity: 0.75 }]}>
          <Text type="smallBold" style={{ color: active ? 'UI.primaryDark' : UI.muted }}>{item.icon} {item.label}</Text>
        </Pressable>;
      })}
    </View>

    <Field label="Observación (opcional)" placeholder="Detalles de la recolección, incidencias o referencia del lugar…"
      multiline maxLength={600} value={observation} onChangeText={setObservation} editable={!busy} />

    <Text type="smallBold">3. Evidencia fotográfica</Text>
    <View style={styles.evidenceRow}>
      {evidence ? <Image source={{ uri: evidence }} style={styles.thumb} accessibilityLabel="Evidencia fotográfica seleccionada" /> :
        <View style={[styles.thumb, styles.thumbEmpty]}><Text style={{ fontSize: 24, color: UI.muted }}>▧</Text><Text type="small" style={{ color: UI.muted, fontSize: 10 }}>Sin foto</Text></View>}
      <View style={styles.evidenceActions}>
        <AppButton secondary title="Tomar foto" loading={picking} disabled={busy} onPress={() => void pickEvidence('camera')} />
        <AppButton secondary title="Adjuntar imagen" disabled={picking || busy} onPress={() => void pickEvidence('library')} />
        {evidence ? <Pressable accessibilityRole="button" onPress={() => setEvidence(null)} hitSlop={8} disabled={busy}>
          <Text type="smallBold" style={{ color: UI.danger, textAlign: 'center' }}>Quitar foto</Text></Pressable> : null}
      </View>
    </View>

    {error ? <Notice error>{error}</Notice> : null}
    {status ? <Notice>{status}</Notice> : null}
    {picking ? <ActivityIndicator color={UI.primary} accessibilityLabel="Abriendo cámara o galería" /> : null}
    <AppButton title="Guardar registro operativo  →" loading={busy} disabled={picking} onPress={() => void submit()} />
    <Text type="small" style={styles.help}>El registro se guarda en Supabase; si la tabla o la conexión no están disponibles, queda pendiente en este dispositivo y se reintenta automáticamente.</Text>
  </Card>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  wasteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  waste: { flexGrow: 1, flexBasis: '30%', minHeight: 76, borderWidth: 1.5, borderColor: UI.border, borderRadius: 14, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'UI.input' },
  wasteIcon: { fontSize: 26, lineHeight: 30 },
  incidenceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  incidence: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: UI.border, backgroundColor: 'UI.input', justifyContent: 'center' },
  incidenceActive: { borderColor: UI.primary, backgroundColor: UI.tint },
  evidenceRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 76, height: 76, borderRadius: 12, backgroundColor: '#E6EBF3' },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: UI.border },
  evidenceActions: { flex: 1, gap: 8 },
  help: { color: UI.muted, fontSize: 11, lineHeight: 16 },
});

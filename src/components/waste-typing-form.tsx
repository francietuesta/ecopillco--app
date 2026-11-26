import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { QrScannerModal } from '@/components/qr-scanner';
import { UI } from '@/constants/theme';
import { assignedDemoRoute } from '@/lib/georeferencing';
import {
  DEMO_SEGREGATION_CODES, findSegregationCode, isValidSegregationCodeFormat, loadSegregationCodes,
  normalizeSegregationCode, type SegregationCatalog, type SegregationCode,
} from '@/lib/segregation';
import {
  MATERIAL_STATES, MATERIAL_TYPES, WASTE_TYPING_KINDS, formatKg, materialColor, saveWasteTyping,
  stateLabel, stateTone, type MaterialState, type MaterialType, type WasteTypingKind,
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
  const [kind, setKind] = useState<WasteTypingKind>('recoleccion');
  const [segCode, setSegCode] = useState('');
  const [codeState, setCodeState] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [codeMessage, setCodeMessage] = useState('');
  const [verifiedEntry, setVerifiedEntry] = useState<SegregationCode | null>(null);
  const [catalog, setCatalog] = useState<SegregationCatalog>({
    codes: DEMO_SEGREGATION_CODES,
    source: 'demo',
  });
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [evidence, setEvidence] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const segMode = kind === 'segregacion';
  // En segregación el QR es un candado: hasta validar al vecino no se muestra
  // ni se habilita ninguno de los pasos de tipificación.
  const unlocked = !segMode || (codeState === 'valid' && !!verifiedEntry);
  const materialStep = segMode ? 2 : 1;
  const detailStep = segMode ? 3 : 2;
  const summaryStep = segMode ? 4 : 3;

  useEffect(() => {
    if (!segMode || catalogLoaded) return;
    let active = true;
    void loadSegregationCodes()
      .then((result) => { if (active) { setCatalog(result); setCatalogLoaded(true); } })
      .catch(() => { if (active) setCatalogLoaded(true); });
    return () => { active = false; };
  }, [segMode, catalogLoaded]);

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
  const ready = selectedCount > 0 && invalidCount === 0 && (!segMode || codeState === 'valid');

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

  const checkCode = (raw = segCode) => {
    const code = normalizeSegregationCode(raw);
    if (code && code !== raw) setSegCode(code);
    if (!code) {
      setCodeState('idle');
      setCodeMessage('');
      setVerifiedEntry(null);
      return false;
    }
    if (!isValidSegregationCodeFormat(code)) {
      setCodeState('invalid');
      setCodeMessage('El código debe tener el formato ECO-SEG-0000.');
      setVerifiedEntry(null);
      return false;
    }
    const entry = findSegregationCode(code, catalog.codes);
    if (!entry) {
      setCodeState('invalid');
      setCodeMessage('Código no registrado o inactivo. Verifica el QR del vecino o el padrón de segregación.');
      setVerifiedEntry(null);
      return false;
    }
    setVerifiedEntry(entry);
    setCodeState('valid');
    setCodeMessage(`Vecino reconocido · ${entry.titular || 'Sin titular'} · ${entry.sector}`);
    // El sector de la parada se toma del padrón del vecino al validar un
    // código distinto, para no mezclar entregas de viviendas diferentes.
    if (verifiedEntry?.codigo !== entry.codigo) setSector(entry.sector);
    return true;
  };

  const handleScanned = (value: string) => {
    const code = normalizeSegregationCode(value);
    setSegCode(code);
    setScannerOpen(false);
    setError('');
    setStatus('');
    checkCode(code);
  };

  const pickEvidence = async (source: 'camera' | 'library') => {
    if (picking || busy) return;
    setPicking(true); setError(''); setStatus('');
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a la cámara para adjuntar la evidencia.');
        const result = await ImagePicker.launchCameraAsync({ quality: 0.5, allowsEditing: true, aspect: [4, 3] });
        if (!result.canceled && result.assets?.[0]) setEvidence(result.assets[0].uri);
      } else {
        if (Platform.OS !== 'web') {
          const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!permission.granted) throw new Error('Permite el acceso a tus fotos para adjuntar la evidencia.');
        }
        const result = await ImagePicker.launchImageLibraryAsync({
          quality: 0.5, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) setEvidence(result.assets[0].uri);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const changeKind = (next: WasteTypingKind) => {
    if (busy) return;
    setKind(next);
    setError('');
    setStatus('');
    if (next === 'recoleccion') {
      // Al salir de segregación se cierra el candado: volver a entrar exige
      // escanear y validar de nuevo el QR del vecino.
      setSegCode('');
      setCodeState('idle');
      setCodeMessage('');
      setVerifiedEntry(null);
      setEvidence(null);
    }
  };

  const changeVecino = () => {
    if (busy) return;
    setSegCode('');
    setCodeState('idle');
    setCodeMessage('');
    setVerifiedEntry(null);
    setSelected([]);
    setDrafts({});
    setObservation('');
    setEvidence(null);
    setError('');
    setStatus('');
    setScannerOpen(true);
  };

  const submit = async () => {
    if (busy || picking) return;
    if (!detail.length) { setError('Selecciona al menos un tipo de residuo aprovechable.'); return; }
    if (!sector.trim()) { setError('Indica el sector o la parada donde realizaste la tipificación.'); return; }
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    if (segMode && !unlocked) {
      setError('Primero escanea y valida el QR del vecino. El formulario permanece bloqueado hasta reconocer su código.');
      return;
    }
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
    const savedKind = kind;
    const savedEvidence = segMode ? evidence : null;

    setBusy(true); setError(''); setStatus('');
    try {
      const result = await saveWasteTyping({
        conductor_id: profile.id,
        conductor_nombre: profile.name,
        ruta_id: route.id,
        sector: sector.trim(),
        observacion: observation.trim(),
        tipo_registro: savedKind,
        codigo_segregacion: segMode ? normalizeSegregationCode(segCode) : '',
        evidencia_local: savedEvidence,
        items,
      });
      const photoNote = savedEvidence
        ? result.evidenciaUrl
          ? ' Foto de evidencia adjuntada.'
          : ' La foto quedó guardada en este dispositivo y se subirá al sincronizar.'
        : '';
      setStatus(result.synced
        ? `✓ Tipificación guardada en Supabase: ${items.length} categoría(s) y ${formatKg(savedTotal)} kg.${photoNote}`
        : `✓ Tipificación guardada en este dispositivo: ${items.length} categoría(s) y ${formatKg(savedTotal)} kg. Se sincronizará cuando la tabla registros_residuos y la conexión estén disponibles.${photoNote}`);
      setSelected([]);
      setDrafts({});
      setObservation('');
      // En segregación se mantiene el modo para escanear al siguiente vecino;
      // el candado vuelve a mostrarse hasta validar un nuevo código.
      setKind(savedKind);
      setSegCode('');
      setCodeState('idle');
      setCodeMessage('');
      setVerifiedEntry(null);
      setEvidence(null);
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

      {unlocked ? <Field label="Sector o parada" placeholder="Sector o zona de recolección" value={sector}
        onChangeText={(value) => { setSector(value); setStatus(''); setError(''); }} editable={!busy} maxLength={120} /> : null}

      <Text type="smallBold">Tipo de tipificación</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de tipificación" style={styles.kindRow}>
        {WASTE_TYPING_KINDS.map((item) => {
          const active = kind === item.id;
          return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
            aria-checked={active} disabled={busy} onPress={() => changeKind(item.id)}
            style={({ pressed }) => [styles.kind, active && styles.kindActive, pressed && { opacity: 0.78 }]}>
            <Text style={styles.kindIcon}>{item.icon}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text type="smallBold" style={{ color: active ? UI.primaryDark : UI.ink }}>{item.label}</Text>
              <Text type="small" style={{ color: active ? '#3B5F8F' : UI.muted, fontSize: 11, lineHeight: 15 }}>{item.detail}</Text>
            </View>
            {active ? <View style={styles.kindCheck}><Text style={styles.kindCheckText}>✓</Text></View> : null}
          </Pressable>;
        })}
      </View>
    </Card>

    {status ? <Notice success>{status}</Notice> : null}

      {segMode ? (unlocked ? <Card style={styles.verifiedCard}>
        <View style={styles.verifiedHead}>
          <View style={styles.verifiedIcon}><Text style={styles.verifiedIconText}>✓</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Badge tone="green" dot>Paso 1 completado</Badge>
            <Text type="subtitle">{verifiedEntry?.titular || 'Vecino empadronado'}</Text>
            <Text type="small" themeColor="textSecondary">{verifiedEntry?.sector}</Text>
          </View>
        </View>
        <View style={styles.codeRow}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text type="smallBold">Código QR validado</Text>
            <Text type="small" themeColor="textSecondary">Formulario de tipificación habilitado para esta entrega.</Text>
          </View>
          <Badge tone="green">{verifiedEntry?.codigo}</Badge>
        </View>
        <AppButton variant="secondary" icon="▣" title="Escanear otro vecino" disabled={busy || picking}
          onPress={changeVecino} />
        <Text type="small" style={styles.help}>
          La entrega quedará asociada a este código. Al cambiar de vecino se limpia la tipificación actual.
        </Text>
      </Card> : <Card>
        <View style={styles.segHeading}>
          <View style={{ flex: 1, gap: 4 }}>
            <Badge tone="blue">Paso 1 · Obligatorio</Badge>
            <Text type="subtitle">Escanea el QR del vecino</Text>
            <Text type="small" themeColor="textSecondary">
              Escanea la tarjeta o bolsa del vecino o escribe su código. El formulario de tipificación se habilitará solo cuando el sistema reconozca al vecino.
            </Text>
          </View>
          <View style={styles.segIconWrap}><Text style={styles.segIcon}>▣</Text></View>
        </View>

        <View style={styles.segActions}>
          <AppButton icon="▣" title="Escanear código QR" disabled={busy || picking}
            onPress={() => setScannerOpen(true)} />
          <AppButton variant="secondary" icon="⌨" title="Validar código" disabled={busy || !segCode.trim()}
            onPress={() => checkCode()} />
        </View>

        <Field label="Código de segregación" placeholder="Ej. ECO-SEG-0001" icon="⌨"
          autoCapitalize="characters" autoCorrect={false} maxLength={40} value={segCode}
          editable={!busy} onChangeText={(value) => {
            setSegCode(value.toUpperCase());
            setCodeState('idle');
            setCodeMessage('');
            setVerifiedEntry(null);
            setError('');
            setStatus('');
          }} onBlur={() => checkCode()} />

        {codeState === 'invalid' ? <Notice error>{codeMessage}</Notice> : null}
        {catalog.source === 'demo'
          ? <Text type="small" style={styles.help}>Modo demostración: puedes probar con los códigos ECO-SEG-0001 a ECO-SEG-0012.</Text>
          : catalog.codes.length === 0
            ? <Notice error>No hay códigos de segregación activos. La municipalidad debe cargar el padrón antes de registrar una segregación.</Notice>
            : catalog.source === 'local'
              ? <Text type="small" style={styles.help}>Padrón disponible sin conexión: {catalog.codes.length} código(s) válido(s).</Text>
              : null}

        <View style={styles.lockedCard}>
          <View style={styles.lockedIcon}><Text style={styles.lockedIconText}>🔒</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text type="smallBold">Formulario bloqueado</Text>
            <Text type="small" themeColor="textSecondary">
              Materiales, pesos, observaciones y evidencia permanecen ocultos hasta validar el QR del vecino.
            </Text>
          </View>
        </View>
      </Card>) : null}

      {unlocked ? <Card>
        <Text type="smallBold">{materialStep}. Selecciona los tipos de residuo</Text>
        <Text type="small" themeColor="textSecondary">Puedes elegir varios materiales en la misma parada.</Text>
        <View accessibilityLabel="Categorías de residuo sólido aprovechable" style={styles.grid}>
          {MATERIAL_TYPES.map((type) => {
            const active = selected.includes(type.id);
            return <Pressable key={type.id} accessibilityRole="checkbox" accessibilityState={{ checked: active }}
              aria-checked={active} accessibilityLabel={`${type.label}, ${type.detail}`} disabled={busy}
              onPress={() => toggleMaterial(type.id)}
              style={({ pressed }) => [styles.material, active && styles.materialActive, pressed && { opacity: 0.75 }]}>
              {active ? <View style={styles.check}><Text style={styles.checkText}>✓</Text></View> : null}
              <View style={[styles.materialIconWrap, { backgroundColor: active ? `${type.color}18` : '#F1F5FA' }]}>
                <Text style={[styles.materialIcon, { color: active ? type.color : UI.muted }]}>{type.icon}</Text>
              </View>
              <Text type="smallBold" style={{ textAlign: 'center', color: active ? UI.ink : UI.muted }}>{type.label}</Text>
              <Text style={[styles.materialDetail, { color: active ? 'UI.primaryDark' : UI.muted }]}>{type.detail}</Text>
            </Pressable>;
          })}
        </View>
      </Card> : null}

      {segMode && unlocked ? <Card>
        <Text type="smallBold">Evidencia de la entrega (opcional)</Text>
        <Text type="small" themeColor="textSecondary">La foto queda asociada al código del vecino como respaldo de la parada.</Text>
        <View style={styles.evidenceRow}>
          {evidence
            ? <Image source={{ uri: evidence }} style={styles.thumb} accessibilityLabel="Evidencia de la segregación" />
            : <View style={[styles.thumb, styles.thumbEmpty]}>
              <Text style={{ fontSize: 24, color: UI.muted }}>▧</Text>
              <Text type="small" style={{ color: UI.muted, fontSize: 10 }}>Sin foto</Text>
            </View>}
          <View style={styles.evidenceActions}>
            <AppButton secondary title="Tomar foto" loading={picking} disabled={busy}
              onPress={() => void pickEvidence('camera')} />
            <AppButton secondary title="Subir imagen" disabled={picking || busy}
              onPress={() => void pickEvidence('library')} />
            {evidence ? <Pressable accessibilityRole="button" disabled={busy || picking}
              onPress={() => setEvidence(null)} hitSlop={8}>
              <Text type="smallBold" style={{ color: UI.danger, textAlign: 'center' }}>Quitar foto</Text>
            </Pressable> : null}
          </View>
        </View>
      </Card> : null}

      {unlocked && selectedCount ? <Card>
      <Text type="smallBold">{detailStep}. Registro detallado por ítem</Text>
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

    {unlocked ? <Card>
      <View style={styles.summaryHeading}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">{summaryStep}. Resumen y confirmación</Text>
          <Text type="small" themeColor="textSecondary">
            {selectedCount ? `${selectedCount} categoría(s) seleccionada(s)` : 'Aún no hay materiales seleccionados'}
          </Text>
        </View>
        <Badge tone={ready ? 'green' : 'gray'}>
          {ready ? 'Listo' : 'Pendiente'}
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

        {segMode ? <View style={styles.segSummary}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text type="smallBold">Segregación · {verifiedEntry?.codigo || normalizeSegregationCode(segCode)}</Text>
            <Text type="small" themeColor="textSecondary">
              {verifiedEntry?.titular || 'Vecino empadronado'} · {evidence ? 'con evidencia fotográfica' : 'sin foto de evidencia'}
            </Text>
          </View>
          <Badge tone="green" dot>Vecino validado</Badge>
        </View> : null}

        {invalidCount ? <Notice error>Completa el peso estimado de {invalidCount} categoría(s) para guardar la tipificación.</Notice> : null}
      </> : <Notice>Selecciona una o varias categorías en el paso {materialStep} para ver el desglose por material.</Notice>}

      {error ? <Notice error>{error}</Notice> : null}
      <AppButton title="Guardar Tipificación" loading={busy} disabled={!selectedCount}
        onPress={() => void submit()} />
      <Text type="small" style={styles.help}>
        Se guarda una fila detallada por material en Supabase (<Text type="smallBold">registros_residuos</Text>).
        Si la tabla o la conexión no están disponibles, el registro queda pendiente en este dispositivo.
      </Text>
    </Card> : null}

    {scannerOpen ? <QrScannerModal visible onClose={() => setScannerOpen(false)} onScanned={handleScanned} /> : null}
  </>;
}

const stateColors: Record<MaterialState, { active: { borderColor: string; backgroundColor: string }; text: string }> = {
  limpio_seco: { active: { borderColor: UI.primary, backgroundColor: UI.tint }, text: 'UI.primaryDark' },
  mezclado: { active: { borderColor: UI.amber, backgroundColor: '#FFF7ED' }, text: UI.amber },
  contaminado: { active: { borderColor: UI.danger, backgroundColor: UI.dangerTint }, text: UI.danger },
};

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kind: { flexGrow: 1, flexBasis: '46%', minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: UI.border, borderRadius: 14, padding: 11, backgroundColor: UI.surface },
  kindActive: { borderColor: UI.primary, backgroundColor: UI.tint },
  kindIcon: { fontSize: 22, lineHeight: 28 },
  kindCheck: { width: 18, height: 18, borderRadius: 9, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  kindCheckText: { color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontWeight: '800' },
  segHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  segIconWrap: { width: 46, height: 46, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  segIcon: { color: UI.primary, fontSize: 24, lineHeight: 30 },
  segActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  evidenceRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 76, height: 76, borderRadius: 12, backgroundColor: '#E6EBF3' },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderStyle: 'dashed', borderColor: UI.border },
  evidenceActions: { flex: 1, gap: 8 },
  segSummary: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 11 },
  verifiedCard: { borderColor: UI.primary, backgroundColor: '#F7FBFF' },
  verifiedHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  verifiedIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  verifiedIconText: { color: UI.primaryDark, fontSize: 22, lineHeight: 28, fontWeight: '800' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 11 },
  lockedCard: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#F1F5FA', borderWidth: 1, borderStyle: 'dashed', borderColor: UI.border, borderRadius: 14, padding: 12 },
  lockedIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E4EBF5', alignItems: 'center', justifyContent: 'center' },
  lockedIconText: { fontSize: 19, lineHeight: 24 },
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

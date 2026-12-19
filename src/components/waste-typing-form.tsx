import { useEffect, useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { pickImageFromLibrary } from '@/lib/pick-image';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { SelectField } from '@/components/ui/select-field';
import { QrScannerModal } from '@/components/qr-scanner';
import { UI } from '@/constants/theme';
import { assignedDemoRoute } from '@/lib/georeferencing';
import {
  findSegregationCode, isScannableSegregationEntry, isValidSegregationCodeFormat, loadSegregationCodes,
  normalizeSegregationCode, PADRON_SEGREGATION_CODES,
  type SegregationCatalog, type SegregationCode,
} from '@/lib/segregation';
import {
  SIMPLE_MATERIAL_CATEGORIES, formatKg, saveWasteTyping,
} from '@/lib/waste-typing';
import { useSession } from '@/lib/session';

type Props = {
  onSaved?: (result: { synced: boolean; totalKg: number; items: number; tipificacionId: string }) => void;
  onCancel?: () => void;
  /** La persona decidió seguir registrando más residuos. */
  onContinue?: () => void;
  /** La persona terminó de registrar. */
  onFinish?: () => void;
};

type MaterialRow = { key: string; category: string; kg: string };

let rowSeed = 0;
function newRow(): MaterialRow {
  rowSeed += 1;
  return { key: `residuo-${rowSeed}`, category: '', kg: '' };
}

export function WasteTypingForm({ onSaved, onCancel, onContinue, onFinish }: Props) {
  const { profile } = useSession();
  const route = assignedDemoRoute(profile?.id || '');
  const [sector, setSector] = useState(route.sector);
  const [rows, setRows] = useState<MaterialRow[]>(() => [newRow()]);
  const [askContinue, setAskContinue] = useState(false);
  const [lastSummary, setLastSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [segCode, setSegCode] = useState('');
  const [codeState, setCodeState] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [codeMessage, setCodeMessage] = useState('');
  const [verifiedEntry, setVerifiedEntry] = useState<SegregationCode | null>(null);
  const [catalog, setCatalog] = useState<SegregationCatalog>({
    codes: PADRON_SEGREGATION_CODES.filter((item) => item.activo && isScannableSegregationEntry(item)),
    source: 'padron',
  });
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [evidence, setEvidence] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const unlocked = codeState === 'valid' && !!verifiedEntry;

  useEffect(() => {
    if (catalogLoaded) return;
    let active = true;
    void loadSegregationCodes()
      .then((result) => { if (active) { setCatalog(result); setCatalogLoaded(true); } })
      .catch(() => { if (active) setCatalogLoaded(true); });
    return () => { active = false; };
  }, [catalogLoaded]);

  const detail = useMemo(() => rows.map((row) => {
    const category = SIMPLE_MATERIAL_CATEGORIES.find((item) => item.label === row.category) ?? null;
    const parsed = Number(row.kg.replace(',', '.'));
    const kg = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    return { row, category, kg, valid: !!category && kg > 0 && kg <= 100000 };
  }), [rows]);
  const filledRows = detail.filter((item) => item.row.category.trim() || item.row.kg.trim());
  const validRows = detail.filter((item) => item.valid);
  const hasInvalidRows = filledRows.some((item) => !item.valid);
  const totalKg = validRows.reduce((sum, item) => sum + item.kg, 0);
  const ready = unlocked && validRows.length > 0 && !hasInvalidRows;

  /** Opciones disponibles para una fila, sin repetir un residuo ya elegido en otra. */
  const optionsFor = (rowKey: string) => SIMPLE_MATERIAL_CATEGORIES
    .map((category) => category.label)
    .filter((label) => !rows.some((other) => other.key !== rowKey && other.category === label));

  const updateRow = (key: string, patch: Partial<MaterialRow>) => {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
    setError('');
    setStatus('');
  };
  const addRow = () => {
    if (busy) return;
    setRows((current) => [...current, newRow()]);
    setError('');
    setStatus('');
  };
  const removeRow = (key: string) => {
    if (busy) return;
    setRows((current) => current.length > 1 ? current.filter((row) => row.key !== key) : current);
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
      setCodeMessage('DNI inválido. Escribe los 8 dígitos.');
      setVerifiedEntry(null);
      return false;
    }
    const entry = findSegregationCode(code, catalog.codes);
    if (!entry) {
      setCodeState('invalid');
      setCodeMessage('El DNI no está en el padrón de segregación.');
      setVerifiedEntry(null);
      return false;
    }
    setVerifiedEntry(entry);
    setCodeState('valid');
    setCodeMessage('');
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
      const picked = await pickImageFromLibrary({ source, aspect: [4, 3] });
      if (picked) setEvidence(picked.uri);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const changeVecino = () => {
    if (busy) return;
    setSegCode('');
    setCodeState('idle');
    setCodeMessage('');
    setVerifiedEntry(null);
    setRows([newRow()]);
    setEvidence(null);
    setError('');
    setStatus('');
    setScannerOpen(true);
  };

  const submit = async () => {
    if (busy || picking) return;
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    if (!unlocked) { setError('Primero valida el DNI del vecino.'); return; }
    if (!sector.trim()) { setError('Falta el sector o la parada.'); return; }
    if (!filledRows.length) { setError('Elige un residuo e indica los kg.'); return; }
    if (hasInvalidRows || !validRows.length) { setError('Completa el residuo y una cantidad válida en kg.'); return; }

    const items = validRows.map((item) => ({
      material: item.category!.material,
      kg: Math.round(item.kg * 100) / 100,
      state: 'limpio_seco' as const,
    }));
    const savedTotal = totalKg;
    const savedEvidence = evidence;

    setBusy(true); setError(''); setStatus('');
    try {
      const result = await saveWasteTyping({
        conductor_id: profile.id,
        conductor_nombre: profile.name,
        ruta_id: route.id,
        sector: sector.trim(),
        observacion: '',
        tipo_registro: 'segregacion',
        codigo_segregacion: normalizeSegregationCode(segCode),
        evidencia_local: savedEvidence,
        items,
      });
      setStatus(result.synced
        ? `✓ Guardado: ${formatKg(savedTotal)} kg.`
        : `✓ Guardado en el dispositivo: ${formatKg(savedTotal)} kg. Se subirá al sincronizar.`);
      // Dejamos el formulario listo para el siguiente registro.
      setRows([newRow()]);
      setSegCode('');
      setCodeState('idle');
      setCodeMessage('');
      setVerifiedEntry(null);
      setEvidence(null);
      setLastSummary(formatKg(savedTotal));
      onSaved?.({ synced: result.synced, totalKg: savedTotal, items: items.length, tipificacionId: result.tipificacionId });
      setAskContinue(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const continueRegistering = () => {
    setAskContinue(false);
    onContinue?.();
  };
  const finishRegistering = () => {
    setAskContinue(false);
    onFinish?.();
  };

  return <>
    <Card>
      <View style={styles.heading}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="subtitle">Tipificación</Text>
          <Text type="small" themeColor="textSecondary">{route.name} · {route.truck}</Text>
        </View>
        {onCancel ? <Pressable accessibilityRole="button" accessibilityLabel="Cerrar tipificación"
          onPress={onCancel} hitSlop={8} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable> : null}
      </View>
    </Card>

    {status ? <Notice success>{status}</Notice> : null}

    {unlocked ? <Card style={styles.verifiedCard}>
      <View style={styles.verifiedHead}>
        <View style={styles.verifiedIcon}><Text style={styles.verifiedIconText}>✓</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text type="subtitle">{verifiedEntry?.titular || 'Vecino empadronado'}</Text>
          <Text type="small" themeColor="textSecondary" numberOfLines={1}>
            {verifiedEntry?.direccion || verifiedEntry?.sector}
          </Text>
        </View>
        <Badge tone="green">{verifiedEntry?.dni || verifiedEntry?.codigo}</Badge>
      </View>
      <Field label="Sector o parada" value={sector} editable={!busy} maxLength={120}
        onChangeText={(value) => { setSector(value); setError(''); }} />
      <AppButton compact variant="secondary" icon="▣" title="Escanear otro DNI" disabled={busy || picking}
        onPress={changeVecino} />
    </Card> : <Card>
      <View style={{ gap: 2 }}>
        <Text type="subtitle">DNI del vecino</Text>
        <Text type="small" themeColor="textSecondary">Escanea el QR o escribe el DNI.</Text>
      </View>
      <View style={styles.segActions}>
        <AppButton icon="▣" title="Escanear QR" disabled={busy || picking}
          onPress={() => setScannerOpen(true)} />
        <AppButton variant="secondary" icon="⌨" title="Validar" disabled={busy || !segCode.trim()}
          onPress={() => checkCode()} />
      </View>
      <Field label="DNI" placeholder="8 dígitos" keyboardType="number-pad" autoCorrect={false}
        maxLength={8} value={segCode} editable={!busy}
        onChangeText={(value) => {
          setSegCode(value.replace(/\D/g, '').slice(0, 8));
          setCodeState('idle');
          setCodeMessage('');
          setVerifiedEntry(null);
          setError('');
          setStatus('');
        }} onBlur={() => checkCode()} />
      {codeState === 'invalid' ? <Notice error>{codeMessage}</Notice> : null}
      {catalog.codes.length === 0 ? <Notice error>No hay vecinos activos en el padrón.</Notice> : null}
    </Card>}

    {unlocked ? <Card>
      <Text type="smallBold">Residuos</Text>
      {rows.map((row, index) => <View key={row.key} style={[styles.rowBox, index > 0 && styles.rowDivider]}>
        <View style={styles.rowHead}>
          <Text type="smallBold">Residuo {index + 1}</Text>
          {rows.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`Quitar residuo ${index + 1}`}
            disabled={busy} hitSlop={8} onPress={() => removeRow(row.key)}>
            <Text style={styles.removeText}>Quitar</Text>
          </Pressable> : null}
        </View>
        <SelectField label="Tipo de residuo" icon="♻️" placeholder="Elige una opción"
          value={row.category} options={optionsFor(row.key)} disabled={busy}
          onChange={(value) => updateRow(row.key, { category: value })} />
        <Field label="Cantidad (kg)" icon="⚖️" placeholder="Ej. 12,5" keyboardType="decimal-pad"
          value={row.kg} maxLength={9} editable={!busy}
          onChangeText={(value) => updateRow(row.key, { kg: value })} />
      </View>)}
      <AppButton compact variant="secondary" icon="＋" title="Agregar otro residuo"
        disabled={busy || rows.length >= SIMPLE_MATERIAL_CATEGORIES.length} onPress={addRow} />
    </Card> : null}

    {unlocked ? <Card>
      <Text type="smallBold">Foto (opcional)</Text>
      <View style={styles.evidenceRow}>
        {evidence
          ? <Image source={{ uri: evidence }} style={styles.thumb} accessibilityLabel="Evidencia de la segregación" />
          : <View style={[styles.thumb, styles.thumbEmpty]}>
              <Text style={{ fontSize: 22, color: UI.muted }}>▧</Text>
            </View>}
        <View style={styles.evidenceActions}>
          <AppButton compact variant="secondary" title="Tomar foto" loading={picking} disabled={busy}
            onPress={() => void pickEvidence('camera')} />
          <AppButton compact variant="secondary" title="Subir imagen" disabled={picking || busy}
            onPress={() => void pickEvidence('library')} />
          {evidence ? <Pressable accessibilityRole="button" disabled={busy || picking}
            onPress={() => setEvidence(null)} hitSlop={8}>
            <Text style={styles.removeText}>Quitar foto</Text>
          </Pressable> : null}
        </View>
      </View>
    </Card> : null}

    {unlocked ? <Card>
      <View style={styles.summaryHeading}>
        <View style={{ flex: 1, gap: 1 }}>
          <Text type="smallBold">Total</Text>
          <Text style={styles.totalValue}>{formatKg(totalKg)} kg</Text>
        </View>
        <Badge tone={ready ? 'green' : 'gray'}>{validRows.length} residuo(s)</Badge>
      </View>
      {error ? <Notice error>{error}</Notice> : null}
      <AppButton title="Guardar tipificación" loading={busy} disabled={busy || picking}
        onPress={() => void submit()} />
    </Card> : null}

    {scannerOpen ? <QrScannerModal visible onClose={() => setScannerOpen(false)} onScanned={handleScanned} /> : null}

    <Modal visible={askContinue} transparent animationType="fade" onRequestClose={finishRegistering}>
      <View style={styles.modalOverlay}>
        <View accessibilityViewIsModal style={styles.modalCard}>
          <Text type="subtitle">¿Deseas seguir registrando?</Text>
          <Text type="small" themeColor="textSecondary">Se guardó {lastSummary || formatKg(totalKg)} kg de residuos.</Text>
          <AppButton title="Sí, seguir registrando" icon="♻️" onPress={continueRegistering} />
          <AppButton title="No, terminar" variant="secondary" onPress={finishRegistering} />
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  segActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  verifiedCard: { borderColor: UI.primary, backgroundColor: '#F7FBFF' },
  verifiedHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  verifiedIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  verifiedIconText: { color: UI.primaryDark, fontSize: 20, lineHeight: 26, fontWeight: '800' },

  rowBox: { gap: 10 },
  rowDivider: { borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 12 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  removeText: { color: UI.danger, fontSize: 12, lineHeight: 17, fontWeight: '700' },

  evidenceRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 70, height: 70, borderRadius: 12, backgroundColor: '#E6EBF3' },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: UI.border },
  evidenceActions: { flex: 1, gap: 8 },

  summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  totalValue: { fontSize: 25, lineHeight: 32, fontWeight: '800', color: UI.primaryDark, letterSpacing: -0.5 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 380, backgroundColor: UI.surface, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: UI.border },
});

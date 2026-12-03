import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Field, Notice } from '@/components/ui/app-ui';
import { QrScannerModal } from '@/components/qr-scanner';
import { UI } from '@/constants/theme';
import {
  findSegregationCode, isScannableSegregationEntry, isValidSegregationCodeFormat, loadSegregationCodes,
  normalizeDni, normalizeSegregationCode, PADRON_SEGREGATION_CODES,
  type SegregationCatalog, type SegregationCode,
} from '@/lib/segregation';

type Props = {
  value: SegregationCode | null;
  onChange: (entry: SegregationCode | null) => void;
  disabled?: boolean;
};

/**
 * Identifica al ciudadano atendido con su DNI. El conductor puede escanear el
 * QR del documento o escribir los 8 dígitos; el registro solo se asocia a un
 * vecino activo del padrón de segregación. Al validarlo se muestran su nombre
 * y su DNI en la parte superior del formulario.
 */
export function CitizenDniPicker({ value, onChange, disabled = false }: Props) {
  const [code, setCode] = useState('');
  const [codeState, setCodeState] = useState<'idle' | 'valid' | 'invalid'>('idle');
  const [codeMessage, setCodeMessage] = useState('');
  const [catalog, setCatalog] = useState<SegregationCatalog>({
    codes: PADRON_SEGREGATION_CODES.filter((item) => item.activo && isScannableSegregationEntry(item)),
    source: 'padron',
  });
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (catalogLoaded) return;
    let active = true;
    void loadSegregationCodes()
      .then((result) => { if (active) { setCatalog(result); setCatalogLoaded(true); } })
      .catch(() => { if (active) setCatalogLoaded(true); });
    return () => { active = false; };
  }, [catalogLoaded]);

  const checkCode = (raw = code) => {
    const normalized = normalizeSegregationCode(raw);
    if (normalized && normalized !== raw) setCode(normalized);
    if (!normalized) {
      setCodeState('idle');
      setCodeMessage('');
      onChange(null);
      return false;
    }
    const dni = normalizeDni(normalized);
    if (!isValidSegregationCodeFormat(normalized)) {
      setCodeState('invalid');
      setCodeMessage('Escribe los 8 dígitos del DNI o escanea el QR del documento del ciudadano.');
      onChange(null);
      return false;
    }
    const entry = findSegregationCode(normalized, catalog.codes);
    if (!entry) {
      setCodeState('invalid');
      setCodeMessage(dni
        ? `El DNI ${dni} no figura en el padrón de segregación o está dado de baja. Pide a la administración que lo registre.`
        : 'El código no está registrado o fue dado de baja. Verifica el QR del ciudadano o consulta con la administración.');
      onChange(null);
      return false;
    }
    setCode(entry.dni || entry.codigo);
    setCodeState('valid');
    setCodeMessage('');
    onChange(entry);
    return true;
  };

  const handleScanned = (raw: string) => {
    setScannerOpen(false);
    checkCode(raw);
  };

  const changeCitizen = () => {
    setScannerOpen(true);
  };

  const catalogHint = catalog.codes.length === 0
    ? 'No hay ciudadanos activos en el padrón. La administración debe registrar los DNI antes de usar el registro operativo.'
    : catalog.source === 'local'
      ? `Padrón disponible sin conexión: ${catalog.codes.length} ciudadano(s) activo(s).`
      : catalog.source === 'supabase'
        ? `Padrón conectado: ${catalog.codes.length} ciudadano(s) activo(s).`
        : `Padrón general 2026 cargado: ${catalog.codes.length} ciudadano(s) activo(s).`;

  return <View style={styles.section}>
    {value ? <View style={styles.verifiedCard}>
      <View style={styles.verifiedHead}>
        <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Badge tone="green" dot>Ciudadano validado</Badge>
          <Text type="subtitle" numberOfLines={2}>{value.titular || 'Ciudadano empadronado'}</Text>
          <Text type="smallBold">{value.dni ? `DNI ${value.dni}` : `Código ${value.codigo}`}</Text>
        </View>
      </View>
      {value.direccion || value.sector ? <Text type="small" themeColor="textSecondary">
        {value.direccion || value.sector}
        {value.codigoVivienda ? ` · Vivienda ${value.codigoVivienda}` : ''}
      </Text> : null}
      <AppButton variant="secondary" icon="▣" title="Escanear otro DNI" disabled={disabled}
        onPress={changeCitizen} />
    </View> : <View style={styles.verifyCard}>
      <Text type="small" themeColor="textSecondary">
        Escanea el QR del DNI o escribe los 8 dígitos. Solo se registrará la recolección si el
        ciudadano figura activo en el padrón de segregación.
      </Text>
      <View style={styles.actions}>
        <AppButton icon="▣" title="Escanear QR del DNI" disabled={disabled}
          onPress={() => setScannerOpen(true)} />
        <AppButton variant="secondary" icon="⌨" title="Validar DNI" disabled={disabled || !code.trim()}
          onPress={() => checkCode()} />
      </View>
      <Field label="DNI del ciudadano" placeholder="Ej. 22642141" icon="⌨" keyboardType="number-pad"
        autoCorrect={false} maxLength={8} value={code} editable={!disabled}
        onChangeText={(text) => {
          setCode(text.replace(/\D/g, '').slice(0, 8));
          setCodeState('idle');
          setCodeMessage('');
          onChange(null);
        }} onBlur={() => checkCode()} />
      {codeState === 'invalid' ? <Notice error>{codeMessage}</Notice> : null}
      <Text type="small" style={styles.hint}>{catalogHint}</Text>
    </View>}

    <QrScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={handleScanned} />
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  verifiedCard: { gap: 10, backgroundColor: UI.tint, borderWidth: 1, borderColor: UI.tintStrong, borderRadius: 16, padding: 12 },
  verifiedHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  check: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  checkText: { color: '#FFFFFF', fontSize: 20, lineHeight: 26, fontWeight: '800' },
  verifyCard: { gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  actions: { gap: 8 },
  hint: { color: UI.muted, fontSize: 11, lineHeight: 16 },
});

import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { formatPoints, linkCitizenSegregationCode, loadCitizenBalance, type CitizenBalance } from '@/lib/citizen-balance';
import { formatKg, formatRecordDate, materialColor, materialIcon } from '@/lib/waste-typing';

/**
 * Tarjeta del inicio ciudadano con el saldo acumulado por material entregado al
 * camión de segregación. Mientras la cuenta no esté vinculada a un código
 * `ECO-SEG`, muestra cifras de ejemplo con el distintivo "Ejemplo".
 */
export function CitizenBalanceCard({ userId, userEmail, onLinked, readOnly = false, guest = false, onRequireAccount }: {
  userId?: string;
  /** Correo de la cuenta; habilita la vista previa de la cuenta de demostración. */
  userEmail?: string;
  onLinked?: () => void;
  /** Oculta los controles de vinculación (vista previa del panel administrativo). */
  readOnly?: boolean;
  /** Modo invitado: el saldo es de ejemplo y cualquier acción pide crear cuenta o iniciar sesión. */
  guest?: boolean;
  onRequireAccount?: () => void;
}) {
  const load = useCallback(() => loadCitizenBalance(userId, userEmail), [userId, userEmail]);
  const { data, loading, error, refresh } = useRemoteData<CitizenBalance | null>(load, null);
  const [code, setCode] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [changeCode, setChangeCode] = useState(false);

  if (loading && !data) {
    return <Card style={styles.center}>
      <ActivityIndicator color={UI.primary} accessibilityLabel="Consultando tu saldo ecológico" />
      <Text type="small" themeColor="textSecondary">Consultando tu saldo ecológico…</Text>
    </Card>;
  }

  if (error || !data) {
    return <Card style={styles.gap}>
      <Notice error>No pudimos consultar tus entregas de segregación. Revisa tu conexión e inténtalo otra vez.</Notice>
      <AppButton icon="↻" title="Reintentar" variant="secondary" compact onPress={refresh} />
    </Card>;
  }

  const demo = data.source === 'demo';
  const materials = data.byMaterial.filter((item) => item.kg > 0);
  const maxKg = Math.max(1, ...materials.map((item) => item.kg));

  const submitLink = async () => {
    if (linking) return;
    if (guest) { onRequireAccount?.(); return; }
    setLinking(true);
    setLinkError('');
    try {
      await linkCitizenSegregationCode(userId, code);
      setCode('');
      setChangeCode(false);
      refresh();
      onLinked?.();
    } catch (caught) {
      setLinkError(caught instanceof Error ? caught.message : 'No pudimos vincular tu código de segregación.');
    } finally {
      setLinking(false);
    }
  };

  return <Card style={styles.gap}>
    <View style={styles.head}>
      <View style={styles.headIcon}><Text style={styles.headEmoji}>♻️</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.tag}>SALDO ACUMULADO · SEGREGACIÓN</Text>
        <Text style={styles.total}>{formatKg(data.totalKg)} kg</Text>
        <Text type="small" themeColor="textSecondary">
          ≈ {formatPoints(data.points)} eco-puntos · {data.stops} entrega{data.stops === 1 ? '' : 's'}
        </Text>
      </View>
      <Badge tone={demo ? 'amber' : 'green'} dot>{demo ? 'Ejemplo' : 'Al día'}</Badge>
    </View>

    {materials.length ? (
      <View style={styles.bars}>
        <View style={styles.barsHead}>
          <Text type="smallBold">Por material</Text>
          <Text type="small" themeColor="textSecondary">Acumulado</Text>
        </View>
        {materials.map((item) => <View key={item.id} style={styles.barRow}>
          <View style={styles.barHead}>
            <Text style={[styles.barIcon, { color: materialColor(item.id) }]}>{materialIcon(item.id)}</Text>
            <Text type="smallBold" style={{ flex: 1 }} numberOfLines={1}>{item.label}</Text>
            <Text type="small" themeColor="textSecondary">
              {formatKg(item.kg)} kg · {item.deliveries} entrega{item.deliveries === 1 ? '' : 's'}
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.round(item.kg / maxKg * 100)}%`, backgroundColor: materialColor(item.id) }]} />
          </View>
        </View>)}
      </View>
    ) : <Text type="small" themeColor="textSecondary">
      Aún no hay entregas registradas para {data.codigo}. Cuando el camión de segregación escanee tu DNI, el detalle aparecerá aquí.
    </Text>}

    <View style={styles.foot}>
      <Text type="small" themeColor="textSecondary">{demo ? 'Sin DNI vinculado' : `DNI / código ${data.codigo}`}</Text>
      <Text type="small" themeColor="textSecondary">
        {data.lastDelivery ? `Última entrega: ${formatRecordDate(data.lastDelivery)}` : 'Sin entregas todavía'}
      </Text>
    </View>

    {demo ? <Notice>
      {guest
        ? 'Estás viendo datos de ejemplo. Crea tu cuenta o inicia sesión para vincular tu DNI y ver tu saldo real.'
        : 'Datos de ejemplo. Vincula tu DNI o el código ECO-SEG de tu tarjeta para ver tu saldo real.'}
    </Notice> : null}

    {!readOnly && guest ? <AppButton icon="👤" title="Crear cuenta o iniciar sesión"
      onPress={() => onRequireAccount?.()} /> : null}

    {!readOnly && !guest && !demo && !changeCode ? <Pressable accessibilityRole="button" hitSlop={8}
      onPress={() => { setChangeCode(true); setLinkError(''); }}>
      <Text type="smallBold" style={styles.changeCode}>Usar otro DNI o código</Text>
    </Pressable> : null}

    {!readOnly && !guest && (demo || changeCode) ? <View style={styles.linkBox}>
      <Text type="smallBold">Vincula tu DNI al programa</Text>
      <Text type="small" themeColor="textSecondary">
        Escribe los 8 dígitos de tu DNI si estás en el padrón de segregación. También puedes usar el
        código ECO-SEG de tu tarjeta. Cuando el camión lo escanee, tus kilos y eco-puntos aparecerán aquí.
      </Text>
      <Field label="DNI o código ECO-SEG" icon="♻️" placeholder="Ej. 22642141" autoCapitalize="characters"
        autoCorrect={false} maxLength={12} value={code} editable={!linking}
        onChangeText={(value) => { setCode(value.toUpperCase()); setLinkError(''); }} />
      {linkError ? <Notice error>{linkError}</Notice> : null}
      <View style={styles.linkActions}>
        <AppButton title={linking ? 'Vinculando…' : 'Vincular código'} loading={linking}
          disabled={!code.trim() || linking} onPress={() => void submitLink()} />
        {changeCode ? <AppButton variant="secondary" title="Cancelar" disabled={linking}
          onPress={() => { setChangeCode(false); setCode(''); setLinkError(''); }} /> : null}
      </View>
    </View> : null}
  </Card>;
}

/**
 * Píldora compacta del saldo ecológico para la cabecera azul del inicio.
 * Muestra los eco-puntos al instante; el detalle completo sigue en la tarjeta
 * "Tu saldo ecológico" más abajo.
 */
export function CitizenPointsPill({ userId, userEmail }: { userId?: string; userEmail?: string }) {
  const load = useCallback(() => loadCitizenBalance(userId, userEmail), [userId, userEmail]);
  const { data, loading } = useRemoteData<CitizenBalance | null>(load, null);
  const demo = data?.source === 'demo';
  const value = data ? formatPoints(data.points) : '—';
  return <View accessible accessibilityRole="text"
    accessibilityLabel={data
      ? `Saldo ecológico: ${value} eco-puntos${demo ? ', datos de ejemplo' : ''}`
      : 'Consultando saldo ecológico'}
    style={styles.pointsPill}>
    <Text style={styles.pointsEmoji}>♻️</Text>
    <Text style={styles.pointsValue}>{loading && !data ? '…' : value}</Text>
    <Text style={styles.pointsUnit}>pts</Text>
    {demo ? <Text style={styles.pointsDemo}>ej.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  pointsPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 6,
  },
  pointsEmoji: { fontSize: 13, lineHeight: 18 },
  pointsValue: { color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  pointsUnit: { color: 'rgba(255,255,255,0.86)', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  pointsDemo: { color: '#FFE0A8', fontSize: 9, lineHeight: 13, fontWeight: '800' },

  center: { alignItems: 'center', gap: 10, paddingVertical: 26 },
  gap: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  headEmoji: { fontSize: 24, lineHeight: 30 },
  tag: { color: UI.muted, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1 },
  total: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: UI.primaryDark, letterSpacing: -0.6 },

  bars: { gap: 10, backgroundColor: UI.input, borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 12 },
  barsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  barRow: { gap: 5 },
  barHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  barIcon: { fontSize: 16, lineHeight: 20, width: 20, textAlign: 'center' },
  barTrack: { height: 8, borderRadius: 999, backgroundColor: '#E4EBF5', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 999 },

  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  changeCode: { color: UI.primary, fontSize: 12, lineHeight: 17 },
  linkBox: { gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 13 },
  linkActions: { gap: 8 },
});

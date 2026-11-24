import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { formatPoints, loadCitizenBalance, type CitizenBalance } from '@/lib/citizen-balance';
import { formatKg, formatRecordDate, materialColor, materialIcon } from '@/lib/waste-typing';

/**
 * Tarjeta del inicio ciudadano con el saldo acumulado por material entregado al
 * camión de segregación. Mientras la cuenta no esté vinculada a un código
 * `ECO-SEG`, muestra cifras de ejemplo con el distintivo "Ejemplo".
 */
export function CitizenBalanceCard({ userId }: { userId?: string }) {
  const load = useCallback(() => loadCitizenBalance(userId), [userId]);
  const { data, loading, error, refresh } = useRemoteData<CitizenBalance | null>(load, null);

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
      Aún no hay entregas registradas para el código {data.codigo}. Cuando el camión de segregación lo escanee, el detalle aparecerá aquí.
    </Text>}

    <View style={styles.foot}>
      <Text type="small" themeColor="textSecondary">Código {data.codigo}</Text>
      <Text type="small" themeColor="textSecondary">
        {data.lastDelivery ? `Última entrega: ${formatRecordDate(data.lastDelivery)}` : 'Sin entregas todavía'}
      </Text>
    </View>

    {demo ? <Notice>
      Datos de ejemplo. Cuando tu cuenta quede vinculada a tu código ECO-SEG verás aquí tu saldo real.
    </Notice> : null}
  </Card>;
}

const styles = StyleSheet.create({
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
});

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { WasteTypingForm } from '@/components/waste-typing-form';
import { AppButton, AppScreen, Badge, Card, EmptyState, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import {
  fetchWasteTyping, formatKg, formatRecordDate, groupWasteTyping, materialColor, materialIcon,
  materialLabel, pendingWasteTyping, stateLabel, stateTone, summarizeWasteTyping,
  syncPendingWasteTyping, typingKindLabel, type WasteTypingRow,
} from '@/lib/waste-typing';
import { useSession } from '@/lib/session';

export default function WasteTypingScreen() {
  const { profile } = useSession();
  const load = useCallback(() => fetchWasteTyping(profile?.id), [profile?.id]);
  const { data: remote, loading, error, refresh } = useRemoteData(load, []);
  const [pending, setPending] = useState<WasteTypingRow[]>([]);
  const [syncing, setSyncing] = useState(true);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    void syncPendingWasteTyping()
      .then(async (synced) => {
        const queued = await pendingWasteTyping();
        if (!active) return;
        setPending(queued);
        if (synced > 0) {
          setSyncMessage(`✓ ${synced} fila(s) pendiente(s) sincronizada(s) con Supabase.`);
          refresh();
        }
      })
      .catch(() => { if (active) setSyncing(false); })
      .finally(() => { if (active) setSyncing(false); });
    return () => { active = false; };
  }, [refresh]);

  const refreshLocal = async () => {
    setPending(await pendingWasteTyping());
    refresh();
  };

  const retrySync = async () => {
    setSyncing(true); setSyncMessage('');
    try {
      const synced = await syncPendingWasteTyping();
      setPending(await pendingWasteTyping());
      setSyncMessage(synced > 0
        ? `✓ ${synced} fila(s) sincronizada(s) con Supabase.`
        : 'Aún no hay conexión o falta la migración de registros_residuos. Las filas siguen guardadas en este dispositivo.');
      if (synced > 0) refresh();
    } finally {
      setSyncing(false);
    }
  };

  const merged = [
    ...pending,
    ...remote.filter((row) => !pending.some((queued) => queued.id === row.id)),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const summary = summarizeWasteTyping(merged);
  const stops = groupWasteTyping(merged);
  const maxMaterialKg = Math.max(1, ...summary.byMaterial.map((item) => item.kg));

  return <AppScreen title="Tipificación" subtitle="EcoPillco · Conductor / Cuadrilla">
    <WasteTypingForm onSaved={() => void refreshLocal()} />

    <SectionTitle>Resumen de la tipificación</SectionTitle>
    <View style={styles.metrics}>
      <Stat value={formatKg(summary.totalKg)} label="kg tipificados" />
      <Stat value={summary.stops} label="paradas" />
      <Stat value={summary.rows} label="categorías" />
    </View>

    {syncMessage ? <Notice success>{syncMessage}</Notice> : null}
    {pending.length ? <Notice>{pending.length} fila(s) detallada(s) guardada(s) en este dispositivo, pendiente(s) de sincronizar con Supabase.</Notice> : null}
    {error ? <Notice error>No pudimos consultar las tipificaciones de Supabase. Las nuevas se guardarán localmente hasta aplicar la migración de registros_residuos o recuperar la conexión.</Notice> : null}
    {pending.length || error ? <AppButton variant="secondary" title="Reintentar sincronización" loading={syncing} onPress={() => void retrySync()} /> : null}

    <SectionTitle>Desglose por tipo de material</SectionTitle>
    <Card>
      {summary.byMaterial.some((item) => item.count) ? summary.byMaterial.filter((item) => item.count).map((item) => <View key={item.id} style={styles.barRow}>
        <View style={styles.barHead}>
          <View style={styles.barLabel}>
            <Text style={[styles.barIcon, { color: materialColor(item.id) }]}>{materialIcon(item.id)}</Text>
            <Text type="smallBold">{item.label}</Text>
          </View>
          <Text type="small" themeColor="textSecondary">{formatKg(item.kg)} kg · {item.count}</Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round(item.kg / maxMaterialKg * 100)}%`, backgroundColor: materialColor(item.id) }]} />
        </View>
      </View>) : <Text type="small" themeColor="textSecondary">Aún no hay materiales tipificados. Guarda la primera parada con el formulario de arriba.</Text>}
    </Card>

    <SectionTitle action={<Badge tone="gray" dot>{stops.length}</Badge>}>Últimas paradas tipificadas</SectionTitle>
    {loading && !merged.length ? <ActivityIndicator color={UI.primary} /> : stops.length ? stops.slice(0, 20).map((stop) => <Card key={stop.tipificacion_id}>
      <View style={styles.stopHead}>
        <Badge tone={stop.tipo_registro === 'segregacion' ? 'blue' : 'gray'}>
          {typingKindLabel(stop.tipo_registro)}
        </Badge>
        <Badge tone="green" dot>{stop.items.length} material(es)</Badge>
        {stop.pending ? <Badge tone="amber">Pendiente local</Badge> : null}
        <Text type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>{formatRecordDate(stop.created_at)}</Text>
      </View>
      <View style={styles.stopTitle}>
        <Text type="subtitle" style={{ flex: 1 }}>{stop.sector}</Text>
        <Text style={styles.stopKg}>{formatKg(stop.totalKg)} kg</Text>
      </View>
      <Text type="small" themeColor="textSecondary">{stop.conductor_nombre || 'Cuadrilla'}</Text>
      {stop.tipo_registro === 'segregacion' ? <View style={styles.segBox}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="smallBold">Código de segregación</Text>
          <Text type="small" themeColor="textSecondary">{stop.codigo_segregacion || 'Sin código'}</Text>
        </View>
        {stop.evidencia_url
          ? <Image source={{ uri: stop.evidencia_url }} style={styles.evidence} accessibilityLabel="Evidencia de segregación" />
          : <Badge tone="gray">Sin foto</Badge>}
      </View> : null}
      {stop.items.map((item) => <View key={item.id} style={styles.itemRow}>
        <Text style={[styles.itemIcon, { color: materialColor(item.material) }]}>{materialIcon(item.material)}</Text>
        <Text type="smallBold" style={{ flex: 1 }}>{materialLabel(item.material)}</Text>
        <Badge tone={stateTone(item.state)}>{stateLabel(item.state)}</Badge>
        <Text type="smallBold" style={styles.itemKg}>{formatKg(item.kg)} kg</Text>
      </View>)}
      {stop.items[0]?.observacion ? <Text type="small" themeColor="textSecondary">{stop.items[0].observacion}</Text> : null}
    </Card>) : <EmptyState title="Sin tipificaciones todavía" description="Selecciona los materiales de tu primera parada en el formulario de arriba." icon="♻️" />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', gap: 8 },
  barRow: { gap: 6 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  barLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barIcon: { fontSize: 18, lineHeight: 22 },
  barTrack: { height: 9, borderRadius: 999, backgroundColor: '#E4EBF5', overflow: 'hidden' },
  barFill: { height: 9, borderRadius: 999 },
  stopHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  stopTitle: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  stopKg: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: UI.primaryDark },
  segBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 12, padding: 10 },
  evidence: { width: 54, height: 54, borderRadius: 10, backgroundColor: '#E6EBF3' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 6 },
  itemIcon: { fontSize: 18, lineHeight: 22, width: 22, textAlign: 'center' },
  itemKg: { minWidth: 58, textAlign: 'right' },
});

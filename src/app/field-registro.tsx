import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { FieldRecordForm } from '@/components/field-record-form';
import { AppButton, AppScreen, Badge, Card, Notice, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import {
  fetchFieldRecords, formatKg, formatRecordDate, incidenceLabel, incidenceTone, pendingFieldRecords,
  summarizeFieldRecords, syncPendingFieldRecords, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import { useSession } from '@/lib/session';

export default function FieldRegistrationScreen() {
  const { profile } = useSession();
  const load = useCallback(() => fetchFieldRecords(profile?.id), [profile?.id]);
  const { data: remote, loading, error, refresh } = useRemoteData(load, []);
  const [pending, setPending] = useState<FieldRecord[]>([]);
  const [syncing, setSyncing] = useState(true);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    let active = true;
    void syncPendingFieldRecords()
      .then(async (synced) => {
        const queued = await pendingFieldRecords();
        if (!active) return;
        setPending(queued);
        if (synced > 0) { setSyncMessage(`✓ ${synced} registro(s) pendiente(s) sincronizado(s) con Supabase.`); refresh(); }
      })
      .catch(() => { if (active) setSyncing(false); })
      .finally(() => { if (active) setSyncing(false); });
    return () => { active = false; };
  }, [refresh]);

  const refreshLocal = async () => {
    setPending(await pendingFieldRecords());
    refresh();
  };

  const retrySync = async () => {
    setSyncing(true); setSyncMessage('');
    try {
      const synced = await syncPendingFieldRecords();
      setPending(await pendingFieldRecords());
      setSyncMessage(synced > 0 ? `✓ ${synced} registro(s) sincronizado(s).` : 'Aún no hay conexión o falta la migración del Módulo 2. Los registros siguen guardados en este dispositivo.');
      if (synced > 0) refresh();
    } finally {
      setSyncing(false);
    }
  };

  const merged = [
    ...pending,
    ...remote.filter((record) => !pending.some((queued) => queued.id === record.id)),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const summary = summarizeFieldRecords(merged);

  return <AppScreen title="Registro Operativo" subtitle="Módulo 2 · Conductores">
    <FieldRecordForm onSaved={() => void refreshLocal()} />

    <AppButton secondary title="Tipificación detallada por categoría  →" onPress={() => router.push('/waste-typing')} />

    <SectionTitle>Resumen de la jornada</SectionTitle>
    <View style={styles.metrics}>
      <Card style={styles.metric}><Text style={styles.metricNumber}>{formatKg(summary.totalKg)}</Text><Text type="small" themeColor="textSecondary">kg registrados</Text></Card>
      <Card style={styles.metric}><Text style={styles.metricNumber}>{summary.count}</Text><Text type="small" themeColor="textSecondary">registros</Text></Card>
      <Card style={styles.metric}><Text style={styles.metricNumber}>{summary.incidents}</Text><Text type="small" themeColor="textSecondary">incidencias</Text></Card>
    </View>

    {syncMessage ? <Notice>{syncMessage}</Notice> : null}
    {pending.length ? <Notice>{pending.length} registro(s) guardado(s) en este dispositivo, pendiente(s) de sincronizar con Supabase.</Notice> : null}
    {error ? <Notice error>No pudimos consultar los registros de Supabase. Los nuevos registros se guardarán localmente hasta aplicar la migración del Módulo 2 o recuperar la conexión.</Notice> : null}
    {pending.length || error ? <AppButton secondary title="Reintentar sincronización" loading={syncing} onPress={() => void retrySync()} /> : null}

    <SectionTitle>Últimos registros</SectionTitle>
    {loading && !merged.length ? <ActivityIndicator color={UI.primary} /> : merged.length ? merged.slice(0, 20).map((record) => <Card key={record.id}>
      <View style={styles.recordHeader}>
        <Badge tone={incidenceTone(record.incidencia)}>{incidenceLabel(record.incidencia)}</Badge>
        {record.pending ? <Badge tone="amber">Pendiente local</Badge> : null}
        <Text type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>{formatRecordDate(record.created_at)}</Text>
      </View>
      <View style={styles.recordBody}>
        {record.evidencia_url ? <Image source={{ uri: record.evidencia_url }} style={styles.thumbnail} accessibilityLabel="Evidencia del registro" /> : null}
        <View style={{ flex: 1, gap: 4 }}>
          <Text type="subtitle">{wasteLabel(record.tipo_residuo)} · {formatKg(record.kg)} kg</Text>
          <Text type="small" themeColor="textSecondary">{record.sector} · {record.conductor_nombre || 'Conductor'}</Text>
          {record.observacion ? <Text type="small" themeColor="textSecondary">{record.observacion}</Text> : null}
        </View>
      </View>
    </Card>) : <Notice>Todavía no hay registros. Guarda el primero con el formulario de arriba.</Notice>}
  </AppScreen>;
}

const styles = StyleSheet.create({
  metrics: { flexDirection: 'row', gap: 10 },
  metric: { flex: 1, padding: 14, gap: 2 },
  metricNumber: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: UI.ink, letterSpacing: -0.5 },
  recordHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  recordBody: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumbnail: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#E5E7EB' },
});

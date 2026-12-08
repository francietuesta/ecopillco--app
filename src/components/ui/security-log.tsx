import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Notice, SectionTitle,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { supabase } from '@/lib/supabase';

/**
 * Bitácora de seguridad del panel.
 *
 * Lee `security_events`, que solo escriben las funciones y triggers del
 * servidor (vinculación de DNI, cambios de rol/estado, límites de reportes y
 * de subida). Un usuario normal no puede insertar eventos falsos ni ver la
 * bitácora: RLS exige rol administrativo o supervisor.
 */

type Severity = 'info' | 'warning' | 'critical';

type SecurityEvent = {
  id: number;
  created_at: string;
  event: string;
  severity: Severity;
  actor_id: string | null;
  subject: string | null;
  detail: Record<string, unknown>;
};

type SecurityLogData = { events: SecurityEvent[]; error: string; now: number };

const FILTERS = ['Todos', 'Críticos', 'Advertencias', 'Informativos'] as const;

const EVENT_LABELS: Record<string, string> = {
  usuario_modificado: 'Cambio de rol, estado o permisos',
  usuario_eliminado: 'Cuenta eliminada',
  segregation_link_attempt: 'Vinculación de saldo (intento)',
  segregation_link_rate_limited: 'Vinculación bloqueada por exceso de intentos',
  segregation_link_unknown: 'Código de segregación inexistente',
  segregation_link_dni_mismatch: 'Intento de vincular un DNI ajeno',
  report_rate_limited: 'Límite de reportes alcanzado',
};

const EMPTY: SecurityLogData = { events: [], error: '', now: 0 };

function labelFor(event: string): string {
  return EVENT_LABELS[event] ?? event.replace(/_/g, ' ');
}

function toneFor(severity: Severity): 'red' | 'amber' | 'blue' {
  if (severity === 'critical') return 'red';
  if (severity === 'warning') return 'amber';
  return 'blue';
}

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
}

function detailText(detail: Record<string, unknown>): string {
  const entries = Object.entries(detail).filter(([, value]) => value !== null && value !== undefined && value !== '');
  if (!entries.length) return '';
  return entries.map(([key, value]) => `${key.replace(/_/g, ' ')}: ${String(value)}`).join(' · ');
}

export function SecurityLog() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Todos');

  const loader = useCallback(async (): Promise<SecurityLogData> => {
    const { data, error } = await supabase
      .from('security_events')
      .select('id, created_at, event, severity, actor_id, subject, detail')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      return {
        events: [],
        now: Date.now(),
        error: error.code === '42P01' || error.code === 'PGRST205'
          ? 'Falta aplicar la migración 202612070005_security_hardening.sql en Supabase.'
          : 'No pudimos leer la bitácora de seguridad con esta cuenta.',
      };
    }
    return { events: (data ?? []) as SecurityEvent[], error: '', now: Date.now() };
  }, []);

  const { data, loading, refresh } = useRemoteData<SecurityLogData>(loader, EMPTY);
  const events = data.events;

  const visible = useMemo(() => {
    if (filter === 'Críticos') return events.filter((item) => item.severity === 'critical');
    if (filter === 'Advertencias') return events.filter((item) => item.severity === 'warning');
    if (filter === 'Informativos') return events.filter((item) => item.severity === 'info');
    return events;
  }, [events, filter]);

  const critical = events.filter((item) => item.severity === 'critical').length;
  const recent24h = data.now
    ? events.filter((item) => data.now - new Date(item.created_at).getTime() < 24 * 3600 * 1000).length
    : 0;

  return <View style={{ gap: 12 }}>
    <SectionTitle>Actividad de seguridad</SectionTitle>
    <Notice>
      Aquí se registran los cambios de rol, suspensiones, vinculaciones de saldo y
      bloqueos automáticos. Solo la administración y supervisión pueden verla.
    </Notice>

    <View style={styles.stats}>
      <Card style={styles.stat}><Text type="title">{recent24h}</Text><Text type="small" themeColor="textSecondary">eventos en 24 h</Text></Card>
      <Card style={styles.stat}><Text type="title">{critical}</Text><Text type="small" themeColor="textSecondary">críticos registrados</Text></Card>
    </View>

    <Chips values={[...FILTERS]} value={filter} onChange={(value) => setFilter(value as typeof filter)} />
    <AppButton secondary title="Actualizar bitácora" loading={loading} onPress={refresh} />

    {data.error ? <Notice error>{data.error}</Notice> : null}
    {!loading && !data.error && !visible.length
      ? <EmptyState icon="🛡️" title="Sin eventos" description="No hay actividad que coincida con el filtro." />
      : null}

    {visible.map((item) => <Card key={item.id} style={styles.event}>
      <View style={styles.eventHead}>
        <Badge tone={toneFor(item.severity)} dot>{item.severity}</Badge>
        <Text type="small" themeColor="textSecondary">{formatWhen(item.created_at)}</Text>
      </View>
      <Text type="smallBold">{labelFor(item.event)}</Text>
      {item.subject ? <Text type="small" themeColor="textSecondary">Referencia: {item.subject}</Text> : null}
      {detailText(item.detail) ? <Text type="small" themeColor="textSecondary">{detailText(item.detail)}</Text> : null}
    </Card>)}
  </View>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, gap: 2 },
  event: { gap: 4, borderLeftWidth: 4, borderLeftColor: UI.primary },
  eventHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

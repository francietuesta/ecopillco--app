import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SearchBar, Stat,
} from '@/components/ui/app-ui';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { UI } from '@/constants/theme';
import { DEMO_FIELD_RECORDS, DEMO_REPORTS } from '@/lib/demo-admin';
import {
  fetchFieldRecords, formatKg, incidenceLabel, resolveFieldRecord, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import { fetchReports, type Report } from '@/lib/reports';
import {
  DEMO_SUPPORT_REQUESTS, loadSupportRequests, supportCategory, updateSupportRequest,
  type SupportRequest, type SupportStatus,
} from '@/lib/support-requests';
import { supabase } from '@/lib/supabase';

/**
 * Bandeja única de "Reportes y Ayuda".
 *
 * Junta en una sola sección los reportes de ciudadanos (alertas de residuos y
 * solicitudes de ayuda de los vecinos) y los reportes de conductores
 * (incidencias de ruta y solicitudes de ayuda de los conductores). Comparte un
 * buscador, filtros de fecha y filtros de estado (resuelto / sin resolver).
 */

type Group = 'ciudadano' | 'conductor';
type Kind = 'alerta' | 'incidencia' | 'solicitud';
type CenterStatus = 'pendiente' | 'revision' | 'resuelto';
type GroupFilter = 'Todo' | 'Reportes de ciudadanos' | 'Reportes de conductores';
type StatusFilter = 'Todos' | 'Sin resolver' | 'Resueltos';

const GROUPS: {
  id: Group; label: string; short: string; icon: string; color: string; description: string;
}[] = [
  {
    id: 'ciudadano', label: 'Reportes de ciudadanos', short: 'Ciudadanos', icon: '🏘️', color: UI.primary,
    description: 'Alertas enviadas desde la app y solicitudes de ayuda de los vecinos.',
  },
  {
    id: 'conductor', label: 'Reportes de conductores', short: 'Conductores', icon: '🚛', color: UI.accent,
    description: 'Incidencias reportadas en la jornada y solicitudes de ayuda de los conductores.',
  },
];

const GROUP_FILTERS: GroupFilter[] = ['Todo', 'Reportes de ciudadanos', 'Reportes de conductores'];
const STATUS_FILTERS: StatusFilter[] = ['Todos', 'Sin resolver', 'Resueltos'];

const KIND: Record<Kind, { label: string; icon: string; color: string }> = {
  alerta: { label: 'Alerta de residuos', icon: '📍', color: UI.primary },
  incidencia: { label: 'Incidencia de ruta', icon: '⚠️', color: UI.accent },
  solicitud: { label: 'Solicitud de ayuda', icon: '💬', color: '#0E7490' },
};

const STATUS_TONE: Record<CenterStatus, 'amber' | 'blue' | 'green'> = {
  pendiente: 'amber', revision: 'blue', resuelto: 'green',
};

type Item = {
  key: string;
  group: Group;
  kind: Kind;
  title: string;
  detail: string;
  author: string;
  contact: string;
  createdAt: string;
  status: CenterStatus;
  photo: string | null;
  report?: Report;
  record?: FieldRecord;
  request?: SupportRequest;
};

function statusLabel(status: CenterStatus) {
  if (status === 'resuelto') return 'Resuelto';
  if (status === 'revision') return 'En revisión';
  return 'Sin resolver';
}

function statusFromReport(report: Report): CenterStatus {
  if (report.estado === 'atendido') return 'resuelto';
  if (report.estado === 'validado' || report.estado === 'en_atencion') return 'revision';
  return 'pendiente';
}

function statusFromRequest(request: SupportRequest): CenterStatus {
  if (request.estado === 'atendida') return 'resuelto';
  if (request.estado === 'en_revision') return 'revision';
  return 'pendiente';
}

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase();
}

function formatCenterDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Primer instante del día para un texto AAAA-MM-DD (hora local). */
function dayStart(value: string): number | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function buildItems(reports: Report[], records: FieldRecord[], requests: SupportRequest[], authorRoles: Record<string, string> = {}): Item[] {
  const alerts = reports.map((report): Item => {
    const authorRole = report.usuario_id ? authorRoles[report.usuario_id] : '';
    const fromDriver = report.rol === 'conductor' || authorRole === 'conductor' || authorRole === 'cuadrilla';
    return {
      key: `alerta-${report.id}`,
      group: fromDriver ? 'conductor' : 'ciudadano',
      kind: 'alerta',
      title: report.descripcion,
      detail: [
        Number.isFinite(Number(report.lat)) && Number.isFinite(Number(report.lng))
          ? `Coordenadas: ${Number(report.lat).toFixed(5)}, ${Number(report.lng).toFixed(5)}`
          : '',
        report.tipo_desecho ? `Tipo de desecho: ${report.tipo_desecho}` : '',
        report.volumen ? `Volumen: ${report.volumen}` : '',
      ].filter(Boolean).join(' · '),
      author: fromDriver ? 'Conductor' : 'Vecino de Pillcomarca',
      contact: '',
      createdAt: report.created_at || new Date().toISOString(),
      status: statusFromReport(report),
      photo: report.foto_url || null,
      report,
    };
  });

  const incidents = records
    .filter((record) => record.incidencia !== 'normal')
    .map((record): Item => ({
      key: `incidencia-${record.id}`,
      group: 'conductor',
      kind: 'incidencia',
      title: `${incidenceLabel(record.incidencia)} · ${wasteLabel(record.tipo_residuo)} ${formatKg(record.kg)} kg`,
      detail: [record.sector, record.observacion].filter(Boolean).join(' — '),
      author: record.conductor_nombre || 'Conductor',
      contact: '',
      createdAt: record.created_at,
      status: record.atendido ? 'resuelto' : 'pendiente',
      photo: record.evidencia_url || null,
      record,
    }));

  const helps = requests.map((request): Item => ({
    key: `solicitud-${request.id}`,
    group: request.rol === 'conductor' ? 'conductor' : 'ciudadano',
    kind: 'solicitud',
    title: `${request.rol === 'conductor' ? 'Incidente' : 'Solicitud'} · ${supportCategory(request.categoria).label}`,
    detail: [
      request.mensaje,
      request.latitud !== null && request.longitud !== null
        ? `📍 Coordenadas: ${request.latitud.toFixed(5)}, ${request.longitud.toFixed(5)}`
        : '',
    ].filter(Boolean).join(' · '),
    author: request.nombre || 'Vecino',
    contact: request.contacto,
    createdAt: request.created_at,
    status: statusFromRequest(request),
    photo: request.imagen_url || null,
    request,
  }));

  return [...alerts, ...incidents, ...helps].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function RequestActions({ request, busy, onPatch }: {
  request: SupportRequest;
  busy: boolean;
  onPatch: (id: string, patch: { estado?: SupportStatus; respuesta?: string }) => Promise<void>;
}) {
  const [reply, setReply] = useState(request.respuesta);

  if (request.estado === 'atendida') {
    return <View style={styles.actionsColumn}>
      {request.respuesta ? <View style={styles.replyBox}>
        <Text type="smallBold" style={styles.replyTitle}>Respuesta enviada</Text>
        <Text type="small" style={styles.replyText}>{request.respuesta}</Text>
      </View> : null}
      <View style={styles.actions}>
        <AppButton compact variant="outline" title="Reabrir solicitud" disabled={busy}
          onPress={() => void onPatch(request.id, { estado: 'pendiente' })} />
      </View>
    </View>;
  }

  return <View style={styles.actionsColumn}>
    <Field label="Respuesta para el vecino o conductor" multiline value={reply} onChangeText={setReply}
      placeholder="Escribe una respuesta clara: qué hará el equipo de limpieza y en qué plazo…" maxLength={1500} />
    <View style={styles.actions}>
      {request.estado === 'pendiente' ? <AppButton compact variant="secondary" title="Marcar en revisión"
        disabled={busy} onPress={() => void onPatch(request.id, { estado: 'en_revision' })} /> : null}
      <AppButton compact title={busy ? 'Guardando…' : 'Responder y cerrar'} loading={busy}
        disabled={busy || !reply.trim()}
        onPress={() => void onPatch(request.id, { respuesta: reply.trim(), estado: 'atendida' })} />
    </View>
  </View>;
}

function ItemCard({ item, busy, onAlert, onRecord, onPatch }: {
  item: Item;
  busy: boolean;
  onAlert: (report: Report, estado: 'validado' | 'atendido') => Promise<void>;
  onRecord: (record: FieldRecord, atendido: boolean) => Promise<void>;
  onPatch: (id: string, patch: { estado?: SupportStatus; respuesta?: string }) => Promise<void>;
}) {
  const kind = KIND[item.kind];
  const group = GROUPS.find((entry) => entry.id === item.group) ?? GROUPS[0];

  return <Card style={styles.itemCard}>
    <View style={styles.itemHead}>
      <View style={[styles.kindIcon, { backgroundColor: `${kind.color}14` }]}>
        <Text style={styles.kindEmoji}>{kind.icon}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">{item.title}</Text>
        <Text type="small" themeColor="textSecondary">{formatCenterDate(item.createdAt)} · {item.author}</Text>
      </View>
      <Badge tone={STATUS_TONE[item.status]} dot>{statusLabel(item.status)}</Badge>
    </View>

    <View style={styles.metaRow}>
      <Badge tone="gray">{kind.label}</Badge>
      <Badge tone={item.group === 'conductor' ? 'amber' : 'blue'}>{group.short}</Badge>
      {item.contact ? <Text type="small" themeColor="textSecondary">📞 {item.contact}</Text> : null}
    </View>

    {item.detail ? <Text type="small" style={styles.itemText}>{item.detail}</Text> : null}

    {item.photo ? <Image source={{ uri: item.photo }} style={styles.photo}
      accessibilityLabel="Foto adjunta al reporte" /> : null}

    {item.kind === 'alerta' && item.report && item.status !== 'resuelto'
      ? <View style={styles.actions}>
        {item.status !== 'revision' ? <AppButton compact variant="outline" title="Validar" disabled={busy}
          onPress={() => void onAlert(item.report!, 'validado')} /> : null}
        <AppButton compact title="Marcar resuelto" color={UI.accent} loading={busy}
          onPress={() => void onAlert(item.report!, 'atendido')} />
      </View>
      : null}

    {item.kind === 'incidencia' && item.record
      ? <View style={styles.actions}>
        <AppButton compact variant={item.record.atendido ? 'outline' : 'primary'} disabled={busy}
          title={item.record.atendido ? 'Reabrir incidencia' : 'Marcar atendida'}
          onPress={() => void onRecord(item.record!, !item.record!.atendido)} />
      </View>
      : null}

    {item.kind === 'solicitud' && item.request
      ? <RequestActions request={item.request} busy={busy} onPatch={onPatch} />
      : null}
  </Card>;
}

export function ReportsCenter() {
  const [reports, setReports] = useState<Report[]>([]);
  const [records, setRecords] = useState<FieldRecord[]>([]);
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [authorRoles, setAuthorRoles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('Todo');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.allSettled([fetchReports(), fetchFieldRecords(), loadSupportRequests()])
      .then(async ([alertResult, recordResult, supportResult]) => {
        if (!active) return;
        const alertDemo = alertResult.status === 'rejected';
        const recordDemo = recordResult.status === 'rejected';
        const support = supportResult.status === 'fulfilled'
          ? supportResult.value
          : { items: DEMO_SUPPORT_REQUESTS, demo: true };
        const nextReports = alertResult.status === 'fulfilled' ? alertResult.value : DEMO_REPORTS;
        setReports(nextReports);
        setRecords(recordResult.status === 'fulfilled' ? recordResult.value : DEMO_FIELD_RECORDS);
        setRequests(support.items);
        setDemo(alertDemo || recordDemo || support.demo);
        setLoading(false);

        // Rol real de quien envió cada alerta: los reportes antiguos no
        // guardaban `rol`, así que se consulta la tabla de usuarios.
        const ids = Array.from(new Set(nextReports.map((item) => item.usuario_id).filter(Boolean))) as string[];
        if (ids.length) {
          try {
            const { data } = await supabase.from('usuarios').select('id, rol').in('id', ids);
            if (!active) return;
            const map: Record<string, string> = {};
            (data || []).forEach((row) => {
              const id = String((row as { id?: string }).id || '');
              if (id) map[id] = String((row as { rol?: string }).rol || '');
            });
            setAuthorRoles(map);
          } catch {
            // Sin permiso de lectura se usa el campo `rol` del propio reporte.
          }
        }
      });
    return () => { active = false; };
  }, [version]);

  const items = useMemo(() => buildItems(reports, records, requests, authorRoles), [reports, records, requests, authorRoles]);

  const updateAlert = async (report: Report, estado: 'validado' | 'atendido') => {
    setBusy(report.id);
    setError('');
    if (report.id.startsWith('demo-')) {
      setReports((current) => current.map((item) => item.id === report.id ? { ...item, estado } : item));
      setBusy(null);
      return;
    }
    try {
      const { error: updateError } = await supabase.from('reportes').update({ estado }).eq('id', report.id);
      if (updateError) throw updateError;
      setReports((current) => current.map((item) => item.id === report.id ? { ...item, estado } : item));
    } catch {
      setError('No se pudo actualizar la alerta. Revisa la conexión y los permisos del panel.');
    } finally {
      setBusy(null);
    }
  };

  const updateRecord = async (record: FieldRecord, atendido: boolean) => {
    setBusy(record.id);
    setError('');
    const result = await resolveFieldRecord(record.id, atendido);
    setRecords((current) => current.map((item) => item.id === record.id ? { ...item, atendido } : item));
    if (!result.synced && !record.id.startsWith('demo-')) {
      setError('El cambio quedó solo en esta pantalla: aplica la migración 202611240004 en Supabase para guardarlo en la bandeja.');
    }
    setBusy(null);
  };

  const patchRequest = async (id: string, patch: { estado?: SupportStatus; respuesta?: string }) => {
    setBusy(id);
    setError('');
    await updateSupportRequest(id, patch);
    setRequests((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
    setBusy(null);
  };

  const from = dayStart(desde);
  const to = dayStart(hasta);
  const invalidDates = (desde.trim() !== '' && from === null) || (hasta.trim() !== '' && to === null);
  const queryText = normalizeText(query.trim());

  const visible = items.filter((item) => {
    if (groupFilter !== 'Todo') {
      const groupId: Group = groupFilter === 'Reportes de ciudadanos' ? 'ciudadano' : 'conductor';
      if (item.group !== groupId) return false;
    }
    if (statusFilter === 'Sin resolver' && item.status === 'resuelto') return false;
    if (statusFilter === 'Resueltos' && item.status !== 'resuelto') return false;

    const time = new Date(item.createdAt).getTime();
    if (from !== null && Number.isFinite(time) && time < from) return false;
    if (to !== null && Number.isFinite(time) && time >= to + 86_400_000) return false;

    if (queryText) {
      const haystack = normalizeText([
        item.title, item.detail, item.author, item.contact, KIND[item.kind].label,
        statusLabel(item.status), formatCenterDate(item.createdAt), item.createdAt, item.createdAt.slice(0, 10),
      ].join(' '));
      if (!haystack.includes(queryText)) return false;
    }
    return true;
  });

  const pending = items.filter((item) => item.status !== 'resuelto').length;
  const resolved = items.filter((item) => item.status === 'resuelto').length;

  const sections = GROUPS
    .filter((group) => groupFilter === 'Todo' || groupFilter === group.label)
    .map((group) => ({ ...group, items: visible.filter((item) => item.group === group.id) }))
    .filter((group) => group.items.length > 0);

  const clearFilters = () => {
    setQuery('');
    setGroupFilter('Todo');
    setStatusFilter('Todos');
    setDesde('');
    setHasta('');
  };

  return <View style={styles.root}>
    <View style={styles.topRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">Una sola bandeja de reportes y ayuda</Text>
        <Text type="small" themeColor="textSecondary">
          Revisa, filtra y cierra los reportes de ciudadanos y de conductores junto con las solicitudes de ayuda.
        </Text>
      </View>
      <Badge tone={pending ? 'amber' : 'green'} dot={pending > 0}>
        {pending ? `${pending} sin resolver` : 'Todo resuelto'}
      </Badge>
    </View>

    {demo ? <Notice>
      Bandeja de demostración: algunas tablas todavía no están en Supabase, así que verás registros de ejemplo junto con los reales. Aplica las migraciones de la carpeta supabase/migrations para recibir todos los reportes.
    </Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}

    <View style={styles.statsRow}>
      <Stat value={pending} label="Sin resolver" icon="⏳" />
      <Stat value={resolved} label="Resueltos" icon="✅" />
      <Stat value={items.length} label="Total" icon="📋" />
    </View>

    <Card style={styles.filters}>
      <SearchBar value={query} onChangeText={setQuery}
        placeholder="Buscar por texto, autor o fecha (18/11/2026)…" />

      <View style={styles.filterBlock}>
        <Text type="smallBold" style={styles.filterLabel}>Mostrar</Text>
        <Chips values={GROUP_FILTERS} value={groupFilter} onChange={(value) => setGroupFilter(value as GroupFilter)} />
      </View>

      <View style={styles.filterBlock}>
        <Text type="smallBold" style={styles.filterLabel}>Estado</Text>
        <Chips values={STATUS_FILTERS} value={statusFilter} onChange={(value) => setStatusFilter(value as StatusFilter)} />
      </View>

      <DateRangePicker desde={desde} hasta={hasta}
        onChange={(from, to) => { setDesde(from); setHasta(to); }}
        label="Rango de fechas"
        hint="Filtra los reportes y solicitudes por el día en que se recibieron." />

      {invalidDates ? <Notice error>Escribe las fechas con el formato AAAA-MM-DD, por ejemplo 2026-11-24.</Notice> : null}

      <View style={styles.filterFoot}>
        <Text type="small" themeColor="textSecondary">{visible.length} de {items.length} resultados</Text>
        <AppButton compact variant="outline" title="Limpiar filtros" onPress={clearFilters} />
      </View>
    </Card>

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando reportes y solicitudes" /> : null}

    {!loading && !visible.length
      ? <EmptyState icon="🔎" title="Sin resultados para estos filtros"
        description="Prueba con otra fecha, cambia el estado o borra el texto de búsqueda." />
      : null}

    {!loading ? sections.map((group, index) => <View key={group.id} style={styles.groupBlock}>
      {index > 0 ? <View style={styles.groupDivider} /> : null}
      <View style={styles.sectionHead}>
        <View style={[styles.sectionIcon, { backgroundColor: `${group.color}14` }]}>
          <Text style={styles.sectionEmoji}>{group.icon}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="subtitle">{group.label}</Text>
          <Text type="small" themeColor="textSecondary">{group.description}</Text>
        </View>
        <Badge tone={group.color === UI.accent ? 'amber' : 'blue'}>{group.items.length}</Badge>
      </View>
      {group.items.map((item) => <ItemCard key={item.key} item={item}
        busy={busy === (item.report?.id ?? item.record?.id ?? item.request?.id)}
        onAlert={updateAlert} onRecord={updateRecord} onPatch={patchRequest} />)}
    </View>) : null}

    <AppButton secondary title="Actualizar bandeja" loading={loading}
      onPress={() => { setLoading(true); setVersion((value) => value + 1); }} />
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  statsRow: { flexDirection: 'row', gap: 10 },
  filters: { gap: 14 },
  filterBlock: { gap: 8 },
  filterLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  dateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dateCell: { flex: 1, minWidth: 160 },
  filterFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupBlock: { gap: 12 },
  groupDivider: { height: 1, backgroundColor: UI.border, marginBottom: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  sectionIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  sectionEmoji: { fontSize: 22, lineHeight: 28 },
  itemCard: { gap: 10 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  kindIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kindEmoji: { fontSize: 20, lineHeight: 26 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  itemText: { fontSize: 13, lineHeight: 19, color: UI.ink },
  photo: { width: '100%', maxWidth: 360, aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: '#E6EBF3' },
  actionsColumn: { gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  replyBox: { gap: 3, backgroundColor: UI.tint, borderRadius: 12, padding: 11 },
  replyTitle: { color: UI.primaryDark, fontSize: 12 },
  replyText: { fontSize: 12.5, lineHeight: 18, color: UI.primaryDark },
});

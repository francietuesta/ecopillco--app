import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import * as XLSX from 'xlsx';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, Notice, SearchBar } from '@/components/ui/app-ui';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { UI } from '@/constants/theme';
import { DEMO_MANAGED_USERS, fetchManagedUsers, roleMeta, type ManagedUser } from '@/lib/admin-users';
import {
  campaignAudienceMeta, campaignStatus, campaignStatusMeta, campaignTypeLabel,
  frequencyLabel, loadCampaigns, type Campaign,
} from '@/lib/campaigns';
import { DEMO_FIELD_RECORDS, DEMO_REPORTS } from '@/lib/demo-admin';
import {
  fetchFieldRecords, formatKg, incidenceLabel, wasteLabel, type FieldRecord,
} from '@/lib/field-records';
import { fetchIncidents, incidentLabel, type IncidentReport } from '@/lib/incidents';
import {
  bannerLocationLabel, DEMO_NOTIFICATIONS, normalizeNotification, noticeAudienceLabel,
  noticeTypeMeta, type AppNotification,
} from '@/lib/notifications';
import { loadTeam, teamRoleLabel, DEMO_TEAM, type TeamMember } from '@/lib/operations-team';
import { fetchReports, type Report } from '@/lib/reports';
import {
  dayLabel, daysLabel, loadAssignments, SEED_ASSIGNMENTS, serviceLabel, shiftLabel,
  type RouteAssignment,
} from '@/lib/route-assignments';
import { REAL_ROUTES } from '@/lib/route-catalog';
import {
  loadSegregationRegistry, PADRON_SEGREGATION_CODES, type SegregationCode,
} from '@/lib/segregation';
import {
  collectionStatusLabel, fetchSegregationCollectionRows, summarizeFamilyCollections,
  type SegregationCollectionRow,
} from '@/lib/segregation-collection';
import { supabase } from '@/lib/supabase';
import {
  DEMO_SUPPORT_REQUESTS, loadSupportRequests, supportCategory, supportStatus,
  type SupportRequest,
} from '@/lib/support-requests';
import {
  fetchWasteTyping, materialLabel, stateLabel, typingKindLabel,
  type WasteTypingRow,
} from '@/lib/waste-typing';
import { fetchWeighings, unitLabel, type WeighingRecord } from '@/lib/weighing';

type Source = 'supabase' | 'demo' | 'local' | 'padron' | 'static' | 'empty';

type Dataset = {
  id: string;
  title: string;
  short: string;
  description: string;
  icon: string;
  category: string;
  source: Source;
  headers: string[];
  widths: number[];
  rows: (string | number)[][];
};

const CATEGORIES = ['Todos', 'Ciudadanía', 'Operación', 'Administración', 'Comunicación'];

const SOURCE_LABEL: Record<Source, string> = {
  supabase: 'Datos reales',
  demo: 'Demostración',
  local: 'Datos locales',
  padron: 'Padrón oficial',
  static: 'Catálogo',
  empty: 'Sin datos',
};

const SOURCE_TONE: Record<Source, 'green' | 'amber' | 'blue' | 'gray'> = {
  supabase: 'green',
  demo: 'amber',
  local: 'blue',
  padron: 'blue',
  static: 'gray',
  empty: 'gray',
};

const REPORT_STATES: Record<string, string> = {
  pendiente: 'Pendiente',
  validado: 'Validado',
  en_atencion: 'En atención',
  atendido: 'Atendido',
};

const WASTE_KINDS: Record<string, string> = {
  'bolsa-domiciliario': 'Bolsa domiciliaria',
  'montículo-grande': 'Montículo grande',
  'escombros-desmonte': 'Escombros / desmonte',
  'residuos-mixteados': 'Residuos mezclados',
};

function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function bool(value: unknown): string {
  return value ? 'Sí' : 'No';
}

function dateText(value?: string | Date | null): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return text(value);
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function numberOrBlank(value: unknown): number | string {
  return typeof value === 'number' && Number.isFinite(value) ? value : '';
}

function stamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Primer instante del día para un texto AAAA-MM-DD (hora local). */
function dayStart(value: string): number | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

async function safe<T>(loader: () => Promise<T>, fallback: T): Promise<{ value: T; ok: boolean }> {
  try {
    return { value: await loader(), ok: true };
  } catch {
    return { value: fallback, ok: false };
  }
}

async function fetchNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notificaciones')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((row) => normalizeNotification(row as Record<string, unknown>));
}

function saveWorkbook(workbook: XLSX.WorkBook, filename: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    throw new Error('La descarga de Excel está disponible en la versión web del panel.');
  }
  const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sheetFrom(dataset: Dataset): XLSX.WorkSheet {
  const worksheet = XLSX.utils.aoa_to_sheet([dataset.headers, ...dataset.rows]);
  worksheet['!cols'] = dataset.widths.map((width) => ({ wch: width }));
  if (dataset.rows.length > 0) {
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { c: 0, r: 0 },
        e: { c: Math.max(0, dataset.headers.length - 1), r: dataset.rows.length },
      }),
    };
  }
  return worksheet;
}

function summarySheet(dataset: Dataset): XLSX.WorkSheet {
  const rows: (string | number)[][] = [
    ['EcoPillco — Reporte operativo'],
    [],
    ['Sección', dataset.title],
    ['Descripción', dataset.description],
    ['Categoría', dataset.category],
    ['Registros exportados', dataset.rows.length],
    ['Columnas', dataset.headers.length],
    ['Fuente', SOURCE_LABEL[dataset.source]],
    ['Generado', dateText(new Date())],
    [],
    ['Nota', 'El archivo se genera al momento de la descarga con la información disponible en el panel.'],
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 26 }, { wch: 90 }];
  return worksheet;
}

export function ExportsCenter() {
  const [reports, setReports] = useState<Report[]>([]);
  const [records, setRecords] = useState<FieldRecord[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [weighings, setWeighings] = useState<WeighingRecord[]>([]);
  const [wasteTyping, setWasteTyping] = useState<WasteTypingRow[]>([]);
  const [collectionRows, setCollectionRows] = useState<SegregationCollectionRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [assignments, setAssignments] = useState<RouteAssignment[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [notices, setNotices] = useState<AppNotification[]>([]);
  const [codes, setCodes] = useState<SegregationCode[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [sources, setSources] = useState<Record<string, Source>>({});
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Todos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const [
      reportsResult, recordsResult, usersResult, weighingsResult, wasteResult,
      incidentsResult, assignmentsResult, campaignsResult, supportResult,
      noticesResult, codesResult, teamResult, collectionResult,
    ] = await Promise.all([
      safe(fetchReports, DEMO_REPORTS),
      safe(fetchFieldRecords, DEMO_FIELD_RECORDS),
      safe(fetchManagedUsers, DEMO_MANAGED_USERS),
      safe(fetchWeighings, [] as WeighingRecord[]),
      safe(fetchWasteTyping, [] as WasteTypingRow[]),
      safe(fetchIncidents, [] as IncidentReport[]),
      safe(loadAssignments, { assignments: SEED_ASSIGNMENTS, source: 'demo' as const }),
      safe(loadCampaigns, { campaigns: [] as Campaign[], source: 'demo' as const }),
      safe(loadSupportRequests, { items: DEMO_SUPPORT_REQUESTS, demo: true }),
      safe(fetchNotifications, DEMO_NOTIFICATIONS),
      safe(loadSegregationRegistry, { codes: PADRON_SEGREGATION_CODES, source: 'padron' as const }),
      safe(loadTeam, { members: DEMO_TEAM, source: 'demo' as const }),
      safe(fetchSegregationCollectionRows, [] as SegregationCollectionRow[]),
    ] as const);

    setReports(reportsResult.value);
    setRecords(recordsResult.value);
    setUsers(usersResult.value);
    setWeighings(weighingsResult.value);
    setWasteTyping(wasteResult.value);
    setCollectionRows(collectionResult.value);
    setIncidents(incidentsResult.value);
    setAssignments(assignmentsResult.value.assignments);
    setCampaigns(campaignsResult.value.campaigns);
    setRequests(supportResult.value.items);
    setNotices(noticesResult.value);
    setCodes(codesResult.value.codes);
    setTeam(teamResult.value.members);
    setSources({
      reports: reportsResult.ok ? 'supabase' : 'demo',
      records: recordsResult.ok ? 'supabase' : 'demo',
      users: usersResult.ok ? 'supabase' : 'demo',
      weighings: weighingsResult.ok ? 'supabase' : 'empty',
      wasteTyping: wasteResult.ok ? 'supabase' : 'empty',
      families: collectionResult.ok ? 'supabase' : 'empty',
      incidents: incidentsResult.ok ? 'supabase' : 'empty',
      assignments: assignmentsResult.ok ? assignmentsResult.value.source : 'demo',
      campaigns: campaignsResult.ok ? campaignsResult.value.source : 'empty',
      requests: supportResult.ok ? (supportResult.value.demo ? 'demo' : 'supabase') : 'demo',
      notices: noticesResult.ok ? 'supabase' : 'demo',
      codes: codesResult.ok ? codesResult.value.source : 'demo',
      team: teamResult.ok ? teamResult.value.source : 'demo',
    });
    setLastUpdate(new Date());
    setLoading(false);
  }, []);

  // La carga inicial consulta varias fuentes de datos de forma asíncrona.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadAll(); }, [loadAll]);

  const familySummary = useMemo(() => summarizeFamilyCollections(
    collectionRows,
    codes,
    { periodDays: null },
  ), [collectionRows, codes]);

  const datasets = useMemo<Dataset[]>(() => {
    const from = dayStart(desde);
    const to = dayStart(hasta);
    const hasRange = (desde.trim() !== '' && from !== null) || (hasta.trim() !== '' && to !== null);
    const inRange = (value?: string | Date | null) => {
      if (!hasRange) return true;
      if (!value) return false;
      const time = new Date(value).getTime();
      if (!Number.isFinite(time)) return false;
      if (from !== null && time < from) return false;
      if (to !== null && time >= to + 86_400_000) return false;
      return true;
    };
    const rangedReports = reports.filter((report) => inRange(report.created_at));
    const rangedRecords = records.filter((record) => inRange(record.created_at));
    const rangedWeighings = weighings.filter((row) => inRange(row.created_at));
    const rangedWasteTyping = wasteTyping.filter((row) => inRange(row.created_at));
    const rangedIncidents = incidents.filter((row) => inRange(row.created_at));
    const rangedRequests = requests.filter((row) => inRange(row.created_at));
    const rangedNotices = notices.filter((row) => inRange(row.created_at));
    return [
    {
      id: 'reportes-ciudadanos', title: 'Reportes ciudadanos', short: 'Reportes',
      description: 'Alertas de puntos críticos enviadas desde la app ciudadana, con estado y ubicación.',
      icon: '⚑', category: 'Ciudadanía', source: sources.reports ?? 'empty',
      headers: ['ID', 'Fecha', 'Descripción', 'Estado', 'Tipo de residuo', 'Volumen', 'Latitud', 'Longitud', 'Foto', 'Usuario ID'],
      widths: [38, 20, 55, 16, 22, 14, 12, 12, 42, 38],
      rows: rangedReports.map((report) => [
        report.id, dateText(report.created_at), report.descripcion,
        REPORT_STATES[report.estado ?? 'pendiente'] ?? text(report.estado),
        WASTE_KINDS[report.tipo_desecho ?? ''] ?? text(report.tipo_desecho),
        text(report.volumen), numberOrBlank(report.lat), numberOrBlank(report.lng),
        text(report.foto_url), text(report.usuario_id),
      ]),
    },
    {
      id: 'registros-campo', title: 'Registros de campo', short: 'Registros',
      description: 'Tipificación, pesaje, incidencias y evidencias registradas por los conductores.',
      icon: '📝', category: 'Operación', source: sources.records ?? 'empty',
      headers: ['ID', 'Fecha', 'Conductor', 'ID conductor', 'Ruta', 'Sector', 'Material', 'Kg', 'Incidencia', 'Observación', 'Evidencia', 'Atendido', 'Pendiente'],
      widths: [38, 20, 24, 38, 18, 28, 14, 10, 22, 50, 42, 10, 12],
      rows: rangedRecords.map((record) => [
        record.id, dateText(record.created_at), record.conductor_nombre, record.conductor_id,
        record.ruta_id, record.sector, wasteLabel(record.tipo_residuo), numberOrBlank(record.kg),
        incidenceLabel(record.incidencia), record.observacion, text(record.evidencia_url),
        bool(record.atendido), bool(record.pending),
      ]),
    },
    {
      id: 'pesajes', title: 'Pesajes', short: 'Pesajes',
      description: 'Control de pesaje por parada, ruta, sector y usuario del programa.',
      icon: '⚖️', category: 'Operación', source: sources.weighings ?? 'empty',
      headers: ['ID', 'Fecha', 'Conductor', 'Ruta', 'Sector', 'Código de usuario', 'Usuario', 'Peso ingresado', 'Unidad', 'Peso (kg)', 'Pendiente'],
      widths: [38, 20, 24, 24, 28, 18, 24, 15, 10, 12, 12],
      rows: rangedWeighings.map((row) => [
        row.id, dateText(row.created_at), row.conductor_nombre, row.ruta_nombre, row.sector,
        row.usuario_codigo, row.usuario_nombre, numberOrBlank(row.peso_ingresado),
        unitLabel(row.unidad), numberOrBlank(row.peso_kg), bool(row.pending),
      ]),
    },
    {
      id: 'tipificacion', title: 'Tipificación de residuos', short: 'Tipificación',
      description: 'Detalle de materiales aprovechables clasificados por conductor y parada.',
      icon: '♻️', category: 'Operación', source: sources.wasteTyping ?? 'empty',
      headers: ['ID', 'Fecha', 'Conductor', 'Ruta', 'Sector', 'Registro', 'DNI del vecino', 'Material', 'Kg', 'Estado', 'Observación', 'Evidencia', 'Pendiente'],
      widths: [38, 20, 24, 18, 28, 18, 22, 14, 10, 14, 45, 42, 12],
      rows: rangedWasteTyping.map((row) => [
        row.id, dateText(row.created_at), row.conductor_nombre, row.ruta_id, row.sector,
        typingKindLabel(row.tipo_registro), row.codigo_segregacion, materialLabel(row.material),
        numberOrBlank(row.kg), stateLabel(row.state), row.observacion, text(row.evidencia_url),
        bool(row.pending),
      ]),
    },
    {
      id: 'recoleccion-familias', title: 'Recolección por familia', short: 'Familias',
      description: 'Kilos, entregas, último recojo y materiales separados por cada familia empadronada.',
      icon: '🏠', category: 'Administración', source: sources.families ?? 'empty',
      headers: ['DNI', 'Familia', 'Dirección', 'Ruta', 'Zona', 'Activo', 'Kg recolectados', 'Entregas', 'Último recojo', 'Días sin recojo', 'Estado', 'Materiales'],
      widths: [14, 30, 38, 10, 8, 10, 15, 10, 20, 14, 20, 60],
      rows: familySummary.families.map((family) => [
        text(family.dni), family.titular, family.direccion || family.sector,
        text(family.routeCode), text(family.zona), bool(family.activo),
        numberOrBlank(family.totalKg), family.deliveries, dateText(family.lastDelivery),
        family.daysSinceLast === null ? '' : family.daysSinceLast,
        collectionStatusLabel(family.status),
        family.byMaterial.map((item) => `${item.label}: ${formatKg(item.kg)} kg`).join(' · '),
      ]),
    },
    {
      id: 'incidencias', title: 'Incidencias operativas', short: 'Incidencias',
      description: 'Obstrucciones, rechazos de material y problemas operativos reportados en campo.',
      icon: '⚠️', category: 'Operación', source: sources.incidents ?? 'empty',
      headers: ['ID', 'Fecha', 'Conductor', 'Tipo', 'Descripción', 'Latitud', 'Longitud', 'Precisión GPS', 'Foto', 'Pendiente'],
      widths: [38, 20, 24, 24, 55, 12, 12, 15, 42, 12],
      rows: rangedIncidents.map((row) => [
        row.id, dateText(row.created_at), row.conductor_nombre, incidentLabel(row.tipo),
        row.descripcion, numberOrBlank(row.latitud), numberOrBlank(row.longitud),
        numberOrBlank(row.precision_gps), text(row.foto_url), bool(row.pending),
      ]),
    },
    {
      id: 'usuarios', title: 'Usuarios y roles', short: 'Usuarios',
      description: 'Cuentas registradas, correo, rol, estado y datos de contacto del vecino.',
      icon: '👥', category: 'Administración', source: sources.users ?? 'empty',
      headers: ['ID', 'Nombre', 'Correo', 'Rol', 'Activo', 'DNI', 'Fecha de nacimiento', 'Teléfono', 'Departamento', 'Provincia', 'Distrito'],
      widths: [38, 28, 32, 16, 10, 14, 18, 16, 18, 18, 18],
      rows: users.map((user) => [
        user.id, user.nombre, user.email, roleMeta(user.rol).label, bool(user.activo),
        text(user.dni), text(user.fechaNacimiento), text(user.telefono), text(user.departamento),
        text(user.provincia), text(user.distrito),
      ]),
    },
    {
      id: 'programacion', title: 'Programación de rutas', short: 'Programación',
      description: 'Cuadrillas, rutas, días, turnos, horarios y zonas asignadas por el municipio.',
      icon: '🗓️', category: 'Operación', source: sources.assignments ?? 'empty',
      headers: ['ID', 'Ruta', 'Código de ruta', 'Servicio', 'Días', 'Turno', 'Hora inicio', 'Hora fin', 'Zona', 'Sector', 'Cuadrilla', 'Conductor', 'Ayudantes', 'Activo', 'Distancia (m)', 'Resumen', 'Actualizado'],
      widths: [38, 20, 16, 14, 28, 12, 12, 12, 22, 28, 20, 24, 30, 10, 14, 50, 20],
      rows: assignments.map((row) => [
        row.id, row.routeName, row.routeId, serviceLabel(row.service), daysLabel(row.days),
        shiftLabel(row.shift), row.startTime, row.endTime, row.zone, row.sector, row.crew,
        row.driverName, row.helpers.join(', '), bool(row.active), numberOrBlank(row.distanceMeters),
        row.routeSummary, dateText(row.updatedAt),
      ]),
    },
    {
      id: 'campanas', title: 'Campañas y pop-ups', short: 'Campañas',
      description: 'Mensajes institucionales, educativos y comerciales con vigencia y audiencia.',
      icon: '📣', category: 'Comunicación', source: sources.campaigns ?? 'empty',
      headers: ['ID', 'Título', 'Tipo', 'Audiencia', 'Frecuencia', 'Inicio', 'Fin', 'Activa', 'Estado', 'Contenido', 'Botón', 'URL del botón', 'Imagen', 'Creado', 'Actualizado'],
      widths: [38, 30, 16, 22, 28, 14, 14, 10, 14, 55, 18, 40, 42, 20, 20],
      rows: campaigns.map((row) => [
        row.id, row.title, campaignTypeLabel(row.type), campaignAudienceMeta(row.audience).label,
        frequencyLabel(row.frequency, row.intervalMinutes), row.startDate, row.endDate,
        bool(row.active), campaignStatusMeta(campaignStatus(row)).label, row.content,
        row.ctaLabel, row.ctaUrl, text(row.imageUrl), dateText(row.createdAt), dateText(row.updatedAt),
      ]),
    },
    {
      id: 'solicitudes-ayuda', title: 'Solicitudes de ayuda', short: 'Solicitudes',
      description: 'Consultas de ciudadanos y conductores atendidas desde el centro de ayuda.',
      icon: '💡', category: 'Comunicación', source: sources.requests ?? 'empty',
      headers: ['ID', 'Fecha', 'Autor', 'Nombre', 'Contacto', 'Categoría', 'Estado', 'Mensaje', 'Respuesta', 'Foto', 'Latitud', 'Longitud'],
      widths: [38, 20, 14, 26, 24, 18, 16, 55, 55, 42, 12, 12],
      rows: rangedRequests.map((row) => [
        row.id, dateText(row.created_at), row.rol === 'conductor' ? 'Conductor' : 'Ciudadano',
        row.nombre, row.contacto, supportCategory(row.categoria).label,
        supportStatus(row.estado).label, row.mensaje, row.respuesta, text(row.imagen_url),
        numberOrBlank(row.latitud), numberOrBlank(row.longitud),
      ]),
    },
    {
      id: 'avisos', title: 'Avisos y notificaciones', short: 'Avisos',
      description: 'Comunicados enviados a ciudadanos, conductores, zonas o todo el distrito.',
      icon: '🔔', category: 'Comunicación', source: sources.notices ?? 'empty',
      headers: ['ID', 'Fecha', 'Título', 'Tipo', 'Audiencia', 'Sector', 'Mensaje', 'Banner', 'Ubicación del banner', 'Imagen', 'Enviado'],
      widths: [38, 20, 32, 16, 24, 18, 55, 10, 20, 42, 20],
      rows: rangedNotices.map((row) => [
        row.id, dateText(row.created_at), row.titulo, noticeTypeMeta(row.tipo).label,
        noticeAudienceLabel(row), text(row.sector), row.contenido, bool(row.banner),
        bannerLocationLabel(row.banner_ubicacion), text(row.imagen_url), dateText(row.fecha_enviado),
      ]),
    },
    {
      id: 'segregacion', title: 'Padrón de segregación', short: 'Segregación',
      description: 'Vecinos empadronados que separan residuos en origen, identificados por DNI y su vivienda.',
      icon: '🏠', category: 'Administración', source: sources.codes ?? 'empty',
      headers: ['DNI', 'Titular', 'Dirección', 'Correo', 'Código de vivienda', 'Zona', 'Ruta', 'En el mapa', 'Activo'],
      widths: [14, 32, 38, 28, 18, 8, 10, 12, 10],
      rows: codes.map((row) => [
        text(row.dni), row.titular, row.direccion || row.sector, text(row.correo), text(row.codigoVivienda),
        text(row.zona), text(REAL_ROUTES.find((route) => route.id === row.routeId)?.code),
        bool(row.latitude != null), bool(row.activo),
      ]),
    },
    {
      id: 'equipo', title: 'Equipo operativo', short: 'Equipo',
      description: 'Titulares y auxiliares con su celular, vehículo y estado de disponibilidad.',
      icon: '🧑‍🔧', category: 'Administración', source: sources.team ?? 'empty',
      headers: ['ID', 'Nombre', 'Rol', 'Celular', 'Vehículo', 'Activo', 'Actualizado'],
      widths: [38, 28, 20, 16, 18, 10, 20],
      rows: team.map((row) => [
        row.id, row.nombre, teamRoleLabel(row.rol), row.celular, row.vehiculo,
        bool(row.activo), dateText(row.updatedAt),
      ]),
    },
    {
      id: 'catalogo-rutas', title: 'Catálogo de rutas', short: 'Rutas',
      description: 'Rutas del servicio, días, horarios, zonas, sectores y calles del recorrido.',
      icon: '🗺️', category: 'Operación', source: 'static',
      headers: ['ID', 'Código', 'Día', 'Inicio', 'Fin', 'Zona', 'Sector', 'Servicio', 'Notas'],
      widths: [14, 14, 12, 10, 10, 24, 30, 16, 70],
      rows: REAL_ROUTES.map((row) => [
        row.id, row.code, dayLabel(row.day), row.startTime, row.endTime, row.zone,
        row.sector, serviceLabel(row.service), row.notes,
      ]),
    },
  ];
  }, [assignments, campaigns, codes, desde, familySummary, hasta, incidents, notices, records, reports, requests, sources, team, users, wasteTyping, weighings]);

  const visible = datasets.filter((dataset) => {
    if (category !== 'Todos' && dataset.category !== category) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [dataset.title, dataset.description, dataset.category, ...dataset.headers]
      .join(' ').toLowerCase().includes(needle);
  });

  const invalidDates = (desde.trim() !== '' && dayStart(desde) === null)
    || (hasta.trim() !== '' && dayStart(hasta) === null);

  const totalRecords = datasets.reduce((total, dataset) => total + dataset.rows.length, 0);
  const demoCount = datasets.filter((dataset) => dataset.source === 'demo').length;
  const emptyCount = datasets.filter((dataset) => dataset.source === 'empty').length;
  const canDownload = Platform.OS === 'web';

  const downloadDataset = (dataset: Dataset) => {
    if (!canDownload) {
      setError('La descarga de Excel está disponible en la versión web del panel administrativo.');
      return;
    }
    try {
      setError('');
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, summarySheet(dataset), 'Resumen');
      XLSX.utils.book_append_sheet(workbook, sheetFrom(dataset), 'Datos');
      saveWorkbook(workbook, `ecopillco-${dataset.id}-${stamp()}.xlsx`);
    } catch {
      setError('No se pudo generar el archivo Excel. Inténtalo otra vez.');
    }
  };

  const downloadAll = () => {
    if (!canDownload) {
      setError('La descarga de Excel está disponible en la versión web del panel administrativo.');
      return;
    }
    try {
      setError('');
      const workbook = XLSX.utils.book_new();
      const index = [
        ['EcoPillco — Exportación completa'],
        ['Generado', dateText(new Date())],
        ['Rango de fechas', desde || hasta
          ? `${desde ? `desde ${desde}` : 'desde el inicio'} ${hasta ? `hasta ${hasta}` : 'hasta hoy'}`
          : 'Todos los registros'],
        ['Secciones', datasets.length],
        ['Registros totales', totalRecords],
        [],
        ['Sección', 'Categoría', 'Fuente', 'Registros'],
        ...datasets.map((dataset) => [dataset.title, dataset.category, SOURCE_LABEL[dataset.source], dataset.rows.length]),
      ];
      const indexSheet = XLSX.utils.aoa_to_sheet(index);
      indexSheet['!cols'] = [{ wch: 34 }, { wch: 20 }, { wch: 18 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(workbook, indexSheet, 'Resumen general');
      for (const dataset of datasets) {
        XLSX.utils.book_append_sheet(workbook, sheetFrom(dataset), dataset.short.slice(0, 31));
      }
      saveWorkbook(workbook, `ecopillco-informacion-completa-${stamp()}.xlsx`);
    } catch {
      setError('No se pudo generar el archivo Excel completo. Inténtalo otra vez.');
    }
  };

  return <View style={styles.root}>
    <Card style={styles.hero}>
      <View style={styles.heroHead}>
        <View style={styles.heroIcon}><Text style={styles.heroEmoji}>📥</Text></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone="blue" dot>Exportaciones</Badge>
          <Text type="title" style={styles.heroTitle}>Descarga la información del distrito</Text>
          <Text type="small" themeColor="textSecondary">
            Un archivo Excel independiente por cada sección del panel. Cada libro incluye una hoja de datos con filtros y una hoja de resumen.
          </Text>
        </View>
      </View>

      <View style={styles.summaryGrid}>
        <View style={styles.summaryItem}><Text style={styles.summaryValue}>{datasets.length}</Text><Text style={styles.summaryLabel}>secciones disponibles</Text></View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}><Text style={styles.summaryValue}>{totalRecords.toLocaleString('es-PE')}</Text><Text style={styles.summaryLabel}>registros en total</Text></View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}><Text style={styles.summaryValue}>{lastUpdate ? new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(lastUpdate) : '—'}</Text><Text style={styles.summaryLabel}>última actualización</Text></View>
      </View>

      <View style={styles.heroActions}>
        <AppButton title="Actualizar datos" icon="🔄" variant="secondary" loading={loading} onPress={() => void loadAll()} />
        <AppButton title="Descargar todo en Excel" icon="📥" onPress={downloadAll} disabled={loading || !canDownload} />
      </View>
      {!canDownload ? <Notice>La descarga de archivos Excel está disponible en la versión web del panel administrativo.</Notice> : null}
      {error ? <Notice error>{error}</Notice> : null}
      {demoCount || emptyCount ? <Notice>
        {demoCount ? `${demoCount} sección(es) usan datos de demostración. ` : ''}
        {emptyCount ? `${emptyCount} sección(es) no tienen registros en este entorno. ` : ''}
        Al aplicar las migraciones y cargar información real, los archivos incluirán esos datos automáticamente.
      </Notice> : null}
    </Card>

    <View style={styles.toolbar}>
      <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar sección, columna o dato…" />
      <Chips values={CATEGORIES} value={category} onChange={setCategory} />
      <DateRangePicker desde={desde} hasta={hasta}
        onChange={(from, to) => { setDesde(from); setHasta(to); }}
        label="Rango de fechas para exportar"
        hint="Se aplica a reportes ciudadanos, registros, pesajes, tipificación, incidencias, solicitudes y avisos." />
      {invalidDates ? <Notice error>Escribe las fechas con el formato AAAA-MM-DD, por ejemplo 2026-11-24.</Notice> : null}
    </View>

    {loading ? <Card style={styles.loadingCard}>
      <ActivityIndicator color={UI.primary} />
      <Text type="small" themeColor="textSecondary">Recopilando la información de todas las secciones…</Text>
    </Card> : <View style={styles.grid}>
      {visible.map((dataset) => <Card key={dataset.id} style={styles.datasetCard}>
        <View style={styles.datasetHead}>
          <View style={styles.datasetIcon}><Text style={styles.datasetEmoji}>{dataset.icon}</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text type="subtitle" style={styles.datasetTitle}>{dataset.title}</Text>
            <Text type="small" themeColor="textSecondary">{dataset.category}</Text>
          </View>
          <Badge tone={SOURCE_TONE[dataset.source]} dot>{SOURCE_LABEL[dataset.source]}</Badge>
        </View>

        <Text type="small" themeColor="textSecondary" style={styles.datasetDescription}>{dataset.description}</Text>

        <View style={styles.metricsRow}>
          <View style={styles.metricBlock}>
            <Text style={styles.metricValue}>{dataset.rows.length.toLocaleString('es-PE')}</Text>
            <Text style={styles.metricLabel}>registros</Text>
          </View>
          <View style={styles.metricBlock}>
            <Text style={styles.metricValue}>{dataset.headers.length}</Text>
            <Text style={styles.metricLabel}>columnas</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.metricLabel}>Incluye</Text>
            <Text type="small" numberOfLines={1} style={styles.columnsPreview}>
              {dataset.headers.slice(0, 3).join(' · ')}{dataset.headers.length > 3 ? ` +${dataset.headers.length - 3}` : ''}
            </Text>
          </View>
        </View>

        <AppButton compact title="Descargar Excel" icon="⬇️" onPress={() => downloadDataset(dataset)} disabled={!canDownload} />
      </Card>)}
    </View>}

    {!loading && visible.length === 0 ? <Card style={styles.loadingCard}>
      <Text type="subtitle">Sin resultados</Text>
      <Text type="small" themeColor="textSecondary">Prueba con otra búsqueda o cambia la categoría.</Text>
    </Card> : null}

    <Card style={styles.footerCard}>
      <Text type="smallBold">¿Qué contiene cada archivo?</Text>
      <Text type="small" themeColor="textSecondary">
        Una hoja “Datos” con los registros y filtros, y una hoja “Resumen” con el nombre de la sección, la fuente, el número de registros y la fecha de generación. El archivo “Descargar todo” reúne todas las secciones en un solo libro de Excel.
      </Text>
    </Card>
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  hero: { gap: 14, backgroundColor: UI.tint, borderColor: UI.tintStrong },
  heroHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 25, lineHeight: 31 },
  heroTitle: { fontSize: 22, lineHeight: 28 },
  heroActions: { gap: 8 },
  summaryGrid: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: UI.border, paddingVertical: 12 },
  summaryItem: { flex: 1, alignItems: 'center', gap: 1 },
  summaryValue: { color: UI.primaryDark, fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  summaryLabel: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600', textAlign: 'center' },
  summaryDivider: { width: 1, height: 34, backgroundColor: UI.border },
  toolbar: { gap: 10 },
  loadingCard: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  datasetCard: { flexGrow: 1, flexBasis: '46%', minWidth: 280, gap: 10 },
  datasetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  datasetIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  datasetEmoji: { fontSize: 21, lineHeight: 27 },
  datasetTitle: { fontSize: 16.5, lineHeight: 22 },
  datasetDescription: { minHeight: 32 },
  metricsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 10 },
  metricBlock: { gap: 1 },
  metricValue: { color: UI.ink, fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.4 },
  metricLabel: { color: UI.muted, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  columnsPreview: { color: UI.ink, marginTop: 1 },
  footerCard: { gap: 4, backgroundColor: UI.input },
});

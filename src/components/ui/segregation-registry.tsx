import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { CitizenBalanceCard } from '@/components/citizen-balance-card';
import { UI } from '@/constants/theme';
import { formatPoints } from '@/lib/citizen-balance';
import { formatKg } from '@/lib/field-records';
import { SEGREGATION_PREVIEW_EMAIL } from '@/lib/preview-citizen';
import { REAL_ROUTES } from '@/lib/route-catalog';
import { isCoordinate, nearestRouteForCoordinate, type Coordinate } from '@/lib/georeferencing';
import {
  fetchSegregationCollectionRows, summarizeFamilyCollections,
  type FamilyCollection, type FamilyCollectionStatus,
} from '@/lib/segregation-collection';
import {
  addSegregationEntry, findPadronHouseByCode, importSegregationEntries, isValidDni,
  loadSegregationRegistry, normalizeDni, removeSegregationEntry, segregationCodeCoordinate,
  setSegregationActive, setSegregationLocation, type SegregationCode,
} from '@/lib/segregation';
import { parseSegregationWorkbook, type ParsedSegregationImport } from '@/lib/segregation-import';
import { pickSpreadsheetFile } from '@/lib/pick-file';

const ALL = 'Todos';
const FILTERS = [ALL, 'Activos', 'Con DNI', 'Sin DNI', 'En el mapa', 'Dados de baja'];
const SECTORS = Array.from(new Set(REAL_ROUTES.map((route) => route.sector)));
const PAGE_SIZE = 40;
const COLLECTION_STATUS_LABEL: Record<FamilyCollectionStatus, string> = {
  al_dia: 'Al día',
  atencion: 'Requiere atención',
  sin_recojo: 'Sin recojo',
};
const ORIGIN_LABEL: Record<string, string> = {
  padron: 'Padrón oficial',
  manual: 'Alta manual',
  demo: 'Demostración',
};

function formatDetailDate(value?: string | null): string {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}>
    <Text type="smallBold" themeColor="textSecondary" style={styles.detailLabel}>{label}</Text>
    <Text type="small" style={styles.detailValue}>{value}</Text>
  </View>;
}

type DraftState = {
  dni: string;
  titular: string;
  sector: string;
  coordinate: Coordinate | null;
  codigoVivienda: string;
  zona: string;
  habitantes: string;
  celular: string;
  correo: string;
  tipoResiduos: string;
  tipoEstablecimiento: string;
  participoAntes: boolean | null;
};

const emptyDraft = (): DraftState => ({
  dni: '', titular: '', sector: '', coordinate: null,
  codigoVivienda: '', zona: '', habitantes: '', celular: '', correo: '',
  tipoResiduos: '', tipoEstablecimiento: '', participoAntes: null,
});

type RegistryWithCollections = Awaited<ReturnType<typeof loadSegregationRegistry>> & {
  families: FamilyCollection[];
};

/** Carga el padrón y cruza las entregas de segregación para mostrar kg y eco-puntos por vecino. */
async function loadRegistryWithCollections(): Promise<RegistryWithCollections> {
  const registry = await loadSegregationRegistry();
  try {
    const rows = await fetchSegregationCollectionRows();
    return { ...registry, families: summarizeFamilyCollections(rows, registry.codes).families };
  } catch {
    // La tabla de tipificación todavía no existe o no es accesible: el padrón se
    // muestra igual, con los vecinos en cero.
    return { ...registry, families: [] };
  }
}

/**
 * Panel administrativo del padrón de segregación en origen.
 *
 * El padrón general 2026 se descarga de Supabase (nunca se empaqueta en la app)
 * y se identifica por DNI. El
 * administrador puede sumar vecinos con su DNI, ubicar su casa en el mapa,
 * darlos de baja temporalmente y quitarlos del padrón. Solo los vecinos
 * activos con DNI pueden validarse cuando el conductor escanea el QR del DNI.
 */
export function SegregationRegistry() {
  const [codes, setCodes] = useState<SegregationCode[]>([]);
  const [collections, setCollections] = useState<FamilyCollection[]>([]);
  const [source, setSource] = useState<'supabase' | 'local' | 'padron'>('padron');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState(ALL);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [confirmCode, setConfirmCode] = useState<string | null>(null);
  const [detailCode, setDetailCode] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importDraft, setImportDraft] = useState<ParsedSegregationImport | null>(null);
  const [draft, setDraft] = useState<DraftState>(() => emptyDraft());
  /** `codigo: null` ubica la casa del formulario; con código, corrige una ya empadronada. */
  const [locator, setLocator] = useState<{ codigo: string | null; coordinate: Coordinate | null } | null>(null);

  const refresh = async () => {
    setLoading(true);
    const registry = await loadRegistryWithCollections();
    setCodes(registry.codes);
    setSource(registry.source);
    setCollections(registry.families);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void loadRegistryWithCollections().then((registry) => {
      if (!active) return;
      setCodes(registry.codes);
      setSource(registry.source);
      setCollections(registry.families);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const withDni = codes.filter((item) => !!item.dni).length;
  const withoutDni = codes.length - withDni;
  const activeCount = codes.filter((item) => item.activo).length;
  const inactiveCount = codes.length - activeCount;
  const locatedCount = codes.filter((item) => !!segregationCodeCoordinate(item)).length;
  /** Entregas por DNI/código; los vecinos sin entregas quedan en cero. */
  const collectionByCode = new Map<string, FamilyCollection>();
  for (const family of collections) {
    if (family.codigo) collectionByCode.set(family.codigo.trim().toUpperCase(), family);
    if (family.dni) collectionByCode.set(family.dni.trim().toUpperCase(), family);
  }
  const familyFor = (entry: SegregationCode) => {
    const dni = (entry.dni || '').trim().toUpperCase();
    const codigo = (entry.codigo || '').trim().toUpperCase();
    return (dni ? collectionByCode.get(dni) : undefined) ?? (codigo ? collectionByCode.get(codigo) : undefined);
  };
  const draftHouse = findPadronHouseByCode(draft.codigoVivienda);
  const draftCoordinate = draft.coordinate && isCoordinate(draft.coordinate)
    ? draft.coordinate
    : draftHouse?.coordinate ?? null;
  const draftRoute = draftCoordinate ? nearestRouteForCoordinate(draftCoordinate) : null;
  const draftDni = normalizeDni(draft.dni);
  const existing = draftDni.length === 8
    ? codes.find((item) => (item.dni || item.codigo) === draftDni)
    : undefined;
  const query = search.trim().toLowerCase();
  const visible = codes.filter((item) => {
    if (filter === 'Activos' && !item.activo) return false;
    if (filter === 'Dados de baja' && item.activo) return false;
    if (filter === 'Con DNI' && !item.dni) return false;
    if (filter === 'Sin DNI' && item.dni) return false;
    if (filter === 'En el mapa' && !item.latitude) return false;
    if (!query) return true;
    return [item.dni, item.codigo, item.titular, item.sector, item.direccion, item.codigoVivienda, item.zona,
      item.dniDeclarado, item.celular, item.correo, item.tipoResiduos, item.tipoEstablecimiento,
      item.habitantes != null ? String(item.habitantes) : '',
      item.numeroPadron != null ? String(item.numeroPadron) : '',
    ].some((value) => (value || '').toLowerCase().includes(query));
  });
  const shown = visible.slice(0, limit);
  const detailEntry = detailCode ? codes.find((item) => item.codigo === detailCode) ?? null : null;
  const detailFamily = detailEntry ? familyFor(detailEntry) : null;
  const detailCoordinate = detailEntry ? segregationCodeCoordinate(detailEntry) : null;
  const detailRoute = detailEntry?.routeId
    ? REAL_ROUTES.find((item) => item.id === detailEntry.routeId) ?? null
    : null;

  const sourceNotice = source === 'supabase'
    ? 'Padrón conectado a Supabase (tabla codigos_segregacion). Los cambios se comparten con los celulares de los conductores y las casas ubicadas aparecen en el mapa de la ruta.'
    : source === 'local'
      ? 'Modo local: el padrón general 2026 está cargado y tus cambios se guardaron en este dispositivo. Aplica la migración de segregación para compartirlos con todos los celulares.'
      : 'Padrón general 2026 oficial cargado en la app. Puedes sumar, ubicar, dar de baja o quitar vecinos; mientras Supabase no tenga la migración aplicada, los cambios quedarán en este dispositivo.';

  const resetLimit = () => setLimit(PAGE_SIZE);

  const add = async () => {
    if (saving) return;
    setError(''); setNotice('');
    setSaving(true);
    try {
      const result = await addSegregationEntry({
        dni: draft.dni,
        titular: draft.titular,
        sector: draft.sector,
        coordinate: draft.coordinate,
        codigoVivienda: draft.codigoVivienda,
        zona: draft.zona,
        habitantes: draft.habitantes.trim() ? Number(draft.habitantes) : undefined,
        celular: draft.celular,
        correo: draft.correo,
        tipoResiduos: draft.tipoResiduos,
        tipoEstablecimiento: draft.tipoEstablecimiento,
        participoAntes: draft.participoAntes ?? undefined,
      }, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setDraft(emptyDraft());
      resetLimit();
      setNotice(`Vecino con DNI ${result.entry.dni} agregado al padrón.${result.entry.latitude != null ? ' Su casa ya aparece en el mapa de la ruta.' : ' Aún no tiene un punto en el mapa; puedes ubicarla desde la lista.'}${result.mode === 'local' ? ' Se guardó en este dispositivo.' : ''}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo empadronar al vecino.');
    } finally {
      setSaving(false);
    }
  };

  const chooseImportFile = async () => {
    if (importing || saving) return;
    setError(''); setNotice('');
    setImporting(true);
    try {
      const picked = await pickSpreadsheetFile();
      if (!picked) return;
      const parsed = parseSegregationWorkbook(picked.data, picked.name);
      if (!parsed.people.length) {
        throw new Error('El archivo no tiene personas para importar. Revisa que tenga columnas de DNI y Nombre.');
      }
      setImportDraft(parsed);
      setNotice(`Archivo «${parsed.fileName}»: ${parsed.people.length} persona(s) detectadas en la hoja «${parsed.sheetName}». Revisa la vista previa y pulsa «Importar al padrón».`);
    } catch (caught) {
      setImportDraft(null);
      setError(caught instanceof Error ? caught.message : 'No se pudo leer el archivo. Usa un Excel (.xlsx/.xls) o CSV.');
    } finally {
      setImporting(false);
    }
  };

  const confirmImport = async () => {
    if (!importDraft || importing || saving) return;
    setImporting(true); setError(''); setNotice('');
    try {
      const result = await importSegregationEntries(importDraft.people, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      resetLimit();
      const summary = [`Se agregaron ${result.added} persona(s) al padrón.`];
      if (result.skipped) {
        summary.push(`${result.skipped} fila(s) omitidas${result.issues[0]?.reason ? `: ${result.issues[0].reason}` : '.'}`);
      }
      if (result.mode === 'local') {
        summary.push('No se pudo sincronizar con Supabase; se guardaron en este dispositivo.');
      }
      setNotice(summary.join(' '));
      setImportDraft(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo importar el archivo.');
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      setError('La plantilla se descarga desde la versión web del panel.');
      return;
    }
    const headers = [
      'DNI', 'Nombre y Apellidos', 'Dirección', 'Código de vivienda', 'Zona', 'Ruta',
      'N° de habitantes', 'N° de Celular', 'Correo electrónico', 'Tipo de residuos',
      '¿Participó anteriormente?', 'Tipo de Establecimiento', 'Latitud', 'Longitud',
    ];
    const worksheet = XLSX.utils.aoa_to_sheet([headers]);
    worksheet['!cols'] = headers.map((header) => ({ wch: Math.max(14, Math.min(36, header.length + 4)) }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Padrón');
    const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'plantilla_padron_segregacion.xlsx';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const openLocator = (codigo: string | null, coordinate: Coordinate | null) => {
    setError(''); setNotice('');
    setLocator({ codigo, coordinate });
  };

  const saveLocation = async () => {
    if (!locator) return;
    const coordinate = locator.coordinate;
    if (!coordinate || !isCoordinate(coordinate)) {
      setError('Marca la casa en el mapa antes de guardar.');
      return;
    }
    if (locator.codigo === null) {
      setDraft((current) => ({ ...current, coordinate }));
      setLocator(null);
      return;
    }
    const codigo = locator.codigo;
    setBusy(codigo); setError(''); setNotice('');
    try {
      const result = await setSegregationLocation(codigo, coordinate, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `${codigo} quedó ubicada en el mapa de su ruta.`
        : `${codigo} quedó ubicada en este dispositivo.`);
      setLocator(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo guardar la ubicación de la casa.');
    } finally {
      setBusy(null);
    }
  };

  const toggleActive = async (entry: SegregationCode) => {
    if (busy) return;
    setBusy(entry.codigo); setError(''); setNotice('');
    try {
      const result = await setSegregationActive(entry.codigo, !entry.activo, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `El DNI ${entry.dni || entry.codigo} quedó ${entry.activo ? 'dado de baja' : 'reactivado'}.`
        : `El DNI ${entry.dni || entry.codigo} quedó ${entry.activo ? 'dado de baja' : 'reactivado'} en este dispositivo.`);
    } catch {
      setError('No se pudo actualizar el estado del vecino.');
    } finally {
      setBusy(null);
      setConfirmCode(null);
    }
  };

  const remove = async (entry: SegregationCode) => {
    if (busy) return;
    setBusy(entry.codigo); setError(''); setNotice('');
    try {
      const result = await removeSegregationEntry(entry.codigo, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `El DNI ${entry.dni || entry.codigo} se quitó del padrón.`
        : `El DNI ${entry.dni || entry.codigo} se quitó del padrón en este dispositivo.`);
    } catch {
      setError('No se pudo quitar al vecino del padrón.');
    } finally {
      setBusy(null);
      setConfirmCode(null);
    }
  };

  return <>
    <Notice>{sourceNotice}</Notice>
    {error ? <Notice error>{error}</Notice> : null}
    {notice ? <Notice success>{notice}</Notice> : null}

    <View style={styles.stats}>
      <Stat value={codes.length} label="en el padrón" icon="👥" />
      <Stat value={withDni} label="con DNI" icon="🪪" />
      <Stat value={activeCount} label="activos" icon="🟢" />
      <Stat value={locatedCount} label="en el mapa" icon="📍" />
      <Stat value={inactiveCount} label="dados de baja" icon="⛔" />
    </View>
    {withoutDni ? <Notice>
      {withoutDni} registro(s) del padrón no tienen DNI válido y no pueden validarse en la tipificación hasta que la administración los complete.
    </Notice> : null}

    <SectionTitle action={<Badge tone="green">Solo lectura</Badge>}>Vista previa del saldo ciudadano</SectionTitle>
    <Notice>
      Así verá el saldo un vecino que ya está dentro del padrón de segregación. Las cifras son de
      demostración y no modifican cuentas reales.
    </Notice>
    <CitizenBalanceCard userEmail={SEGREGATION_PREVIEW_EMAIL} readOnly />

    <SectionTitle action={<Badge tone="blue">DNI</Badge>}>Agregar vecino al padrón</SectionTitle>
    <Card style={styles.form}>
      <View style={styles.fieldsRow}>
        <View style={styles.fieldDni}>
          <Field label="DNI del vecino" icon="🪪" value={draft.dni} maxLength={8}
            keyboardType="number-pad" placeholder="Ej. 22642141"
            hint="Es el dato que el conductor escanea o escribe."
            onChangeText={(value) => {
              setDraft((current) => ({ ...current, dni: value.replace(/\D/g, '').slice(0, 8) }));
              setError(''); setNotice('');
            }} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Vecino o familia" icon="👤" value={draft.titular} maxLength={120}
            placeholder="Ej. Familia Quispe"
            onChangeText={(value) => setDraft((current) => ({ ...current, titular: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Dirección o sector" icon="📍" value={draft.sector} maxLength={120}
            placeholder="Ej. Calle San Andrés Mz. B Lt. 4"
            hint="El sector debe coincidir con la ruta que pasa por su casa."
            onChangeText={(value) => setDraft((current) => ({ ...current, sector: value }))} />
        </View>
      </View>

      <View style={styles.fieldsRow}>
        <View style={styles.fieldWide}>
          <Field label="Código de vivienda (opcional)" icon="🏠" value={draft.codigoVivienda} maxLength={30}
            placeholder="Ej. Z1I-V0001"
            hint={draftHouse
              ? `Casa del padrón: ${draftHouse.routeId ? draftHouse.routeId.replace('ruta-', 'RUTA ') : ''} · Zona ${draftHouse.zona || '—'} (se ubica sola en el mapa).`
              : 'Si coincide con una casa del padrón, se asigna su ruta, zona y punto.'}
            onChangeText={(value) => setDraft((current) => ({ ...current, codigoVivienda: value }))} />
        </View>
        <View style={styles.fieldSmall}>
          <Field label="Zona (opcional)" icon="🗺️" value={draft.zona} maxLength={10}
            keyboardType="number-pad" placeholder="Ej. 1"
            onChangeText={(value) => setDraft((current) => ({ ...current, zona: value }))} />
        </View>
        <View style={styles.fieldSmall}>
          <Field label="Habitantes (opcional)" icon="👥" value={draft.habitantes} maxLength={3}
            keyboardType="number-pad" placeholder="Ej. 4"
            onChangeText={(value) => setDraft((current) => ({ ...current, habitantes: value.replace(/\D/g, '') }))} />
        </View>
      </View>
      <View style={styles.fieldsRow}>
        <View style={styles.fieldWide}>
          <Field label="Celular (opcional)" icon="📞" value={draft.celular} maxLength={20}
            keyboardType="phone-pad" placeholder="Ej. 987 654 321"
            onChangeText={(value) => setDraft((current) => ({ ...current, celular: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Correo (opcional)" icon="✉️" value={draft.correo} maxLength={160}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
            placeholder="Ej. vecino@correo.com"
            onChangeText={(value) => setDraft((current) => ({ ...current, correo: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Tipo de establecimiento (opcional)" icon="🏪" value={draft.tipoEstablecimiento} maxLength={60}
            placeholder="Ej. Vivienda, Bodega, Ferretería"
            onChangeText={(value) => setDraft((current) => ({ ...current, tipoEstablecimiento: value }))} />
        </View>
      </View>
      <View style={styles.sectorChips}>
        <Text type="small" themeColor="textSecondary">Tipo de residuos (opcional):</Text>
        <Chips values={['Inorgánico', 'Inorgánico y Orgánico', 'Orgánico']} value={draft.tipoResiduos}
          onChange={(value) => setDraft((current) => ({ ...current, tipoResiduos: value }))} />
      </View>
      <View style={styles.sectorChips}>
        <Text type="small" themeColor="textSecondary">¿Participó antes? (opcional):</Text>
        <Chips values={['Sí', 'No']}
          value={draft.participoAntes === true ? 'Sí' : draft.participoAntes === false ? 'No' : ''}
          onChange={(value) => setDraft((current) => ({ ...current, participoAntes: value === 'Sí' }))} />
      </View>

      {draftDni.length === 8 && existing ? <Notice error>
        El DNI {draftDni} ya pertenece a {existing.titular || 'un vecino del padrón'}
        {existing.codigoVivienda ? ` (vivienda ${existing.codigoVivienda})` : ''}.
        {!existing.activo ? ' Está dado de baja: reactívalo desde la lista.' : ' No es necesario volver a agregarlo.'}
      </Notice> : draft.dni.length > 0 && draftDni.length < 8 ? <Text type="small" style={styles.hint}>
        El DNI debe tener 8 dígitos ({draft.dni.length}/8).
      </Text> : null}

      <View style={styles.sectorChips}>
        <Text type="small" themeColor="textSecondary">Sectores de las rutas:</Text>
        <Chips values={SECTORS} value={draft.sector}
          onChange={(sector) => setDraft((current) => ({ ...current, sector }))} />
      </View>

      <View style={styles.locationBox}>
        <View style={styles.locationIcon}><Text style={styles.locationEmoji}>🗺️</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="smallBold">
            {draftCoordinate ? `Casa ubicada · ${draftRoute?.name ?? ''}` : 'Casa sin ubicar en el mapa'}
          </Text>
          <Text type="small" themeColor="textSecondary">
            {draftCoordinate
              ? `${draftCoordinate.latitude.toFixed(5)}, ${draftCoordinate.longitude.toFixed(5)}`
              : 'Ubícala para que aparezca sobre la ruta del camión de segregación.'}
          </Text>
        </View>
        <AppButton compact variant="outline" title={draftCoordinate ? 'Cambiar' : 'Ubicar'}
          onPress={() => openLocator(null, draftCoordinate)} />
      </View>

      <AppButton icon="➕" title={saving ? 'Agregando…' : 'Agregar al padrón'}
        loading={saving} disabled={!isValidDni(draft.dni) || !!existing || saving}
        onPress={() => void add()} />
    </Card>

    <SectionTitle action={<Badge tone="blue">Excel / CSV</Badge>}>Importar personas desde Excel</SectionTitle>
    <Card style={styles.importCard}>
      <Text type="small" themeColor="textSecondary">
        Sube un Excel (.xlsx/.xls) o CSV con columnas DNI y Nombre (obligatorias) y, si las tienes, Dirección,
        Código de vivienda, Zona, Ruta, N° de habitantes, N° de Celular, Correo electrónico, Tipo de residuos,
        ¿Participó anteriormente?, Tipo de Establecimiento, Latitud y Longitud. Los DNI que ya existen se omiten;
        las filas sin DNI válido se agregan como «Sin DNI».
      </Text>
      <View style={styles.importActions}>
        <AppButton compact icon="📥" variant="secondary"
          title={importing && !importDraft ? 'Leyendo…' : 'Elegir Excel o CSV'}
          loading={importing && !importDraft} disabled={saving || importing}
          onPress={() => void chooseImportFile()} />
        {Platform.OS === 'web' ? <AppButton compact variant="outline" icon="⬇️" title="Descargar plantilla"
          disabled={importing} onPress={downloadTemplate} /> : null}
      </View>
      {importDraft ? <View style={styles.importPreview}>
        <Text type="smallBold">{importDraft.fileName}</Text>
        <Text type="small" themeColor="textSecondary">
          Hoja «{importDraft.sheetName}» · {importDraft.people.length} persona(s) detectadas
          {importDraft.skippedRows ? ` · ${importDraft.skippedRows} fila(s) ignoradas` : ''}
        </Text>
        <Text type="small" themeColor="textSecondary">
          Vista previa: {importDraft.people.slice(0, 3).map((person) => `${person.titular}${person.dni ? ` (${person.dni})` : ' (sin DNI)'}`).join(' · ')}
          {importDraft.people.length > 3 ? ` · +${importDraft.people.length - 3} más` : ''}
        </Text>
        {importDraft.warnings.map((warning) => <Text key={warning} type="small" themeColor="textSecondary">{warning}</Text>)}
        <View style={styles.importActions}>
          <AppButton compact icon="✅"
            title={importing ? 'Importando…' : `Importar ${importDraft.people.length} al padrón`}
            loading={importing} disabled={importing || saving} onPress={() => void confirmImport()} />
          <AppButton compact variant="outline" title="Cancelar" disabled={importing}
            onPress={() => setImportDraft(null)} />
        </View>
      </View> : null}
    </Card>

    <SectionTitle action={<Badge tone="gray">{visible.length.toLocaleString('es-PE')} de {codes.length.toLocaleString('es-PE')}</Badge>}>
      Vecinos empadronados
    </SectionTitle>

    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <SearchBar value={search} onChangeText={(value) => { setSearch(value); resetLimit(); }}
          placeholder="Buscar por DNI, nombre, dirección o código" />
      </View>
      <Chips values={FILTERS} value={filter}
        onChange={(value) => { setFilter(value); resetLimit(); }} />
    </View>

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando el padrón" />
      : shown.length ? shown.map((entry) => {
        const working = busy === entry.codigo;
        const coordinate = segregationCodeCoordinate(entry);
        const route = entry.routeId ? REAL_ROUTES.find((item) => item.id === entry.routeId) : null;
        const family = familyFor(entry);
        const details = [
          entry.numeroPadron != null ? `N° ${entry.numeroPadron}` : '',
          entry.habitantes != null ? `👥 ${entry.habitantes} hab.` : '',
          entry.celular ? `📞 ${entry.celular}` : '',
          entry.correo ? `✉️ ${entry.correo}` : '',
          entry.tipoResiduos ? `♻️ ${entry.tipoResiduos}` : '',
          entry.tipoEstablecimiento ? `🏪 ${entry.tipoEstablecimiento}` : '',
          entry.participoAntes != null ? `Participó antes: ${entry.participoAntes ? 'Sí' : 'No'}` : '',
        ].filter(Boolean).join(' · ');
        return <Card key={entry.dni || entry.codigo} style={styles.entryCard}>
          <View style={styles.entryHead}>
            <View style={[styles.entryIcon, !entry.activo && styles.entryIconMuted]}>
              <Text style={styles.entryEmoji}>🧑‍🌾</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <View style={styles.entryMeta}>
                <Text style={styles.entryCode}>{entry.dni ? `DNI ${entry.dni}` : `Sin DNI · ${entry.codigoVivienda || entry.codigo}`}</Text>
                {entry.zona ? <Badge tone="gray">Zona {entry.zona}</Badge> : null}
                {route ? <Badge tone="blue">{route.code}</Badge> : null}
              </View>
              <Text type="smallBold">{entry.titular || 'Sin nombre registrado'}</Text>
              <Text type="small" themeColor="textSecondary">{entry.direccion || entry.sector}</Text>
              {entry.dniDeclarado && !entry.dni ? <Text type="small" themeColor="textSecondary">
                🪪 DNI registrado: {entry.dniDeclarado} (por revisar)
              </Text> : null}
              {details ? <Text type="small" themeColor="textSecondary">{details}</Text> : null}
              <Text type="small" themeColor="textSecondary">
                {entry.codigoVivienda ? `Vivienda ${entry.codigoVivienda} · ` : ''}
                {coordinate
                  ? `📍 En el mapa · ${nearestRouteForCoordinate(coordinate).name}`
                  : '📍 Sin ubicación en el mapa'}
              </Text>
            </View>
            <Badge tone={entry.activo ? 'green' : 'gray'} dot>{entry.activo ? 'Activo' : 'Inactivo'}</Badge>
          </View>

          <View style={styles.entryMetrics}>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{formatKg(family?.totalKg ?? 0)} kg</Text>
              <Text style={styles.metricLabel}>acumulado</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{formatPoints(family?.points ?? 0)}</Text>
              <Text style={styles.metricLabel}>eco-puntos</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.metricValue}>{family?.deliveries ?? 0}</Text>
              <Text style={styles.metricLabel}>entregas</Text>
            </View>
          </View>

          <View style={styles.entryActions}>
            {confirmCode === entry.codigo ? <>
              <Text type="small" themeColor="textSecondary">
                ¿Quitar a {entry.titular || 'este vecino'} (DNI {entry.dni || entry.codigo}) del padrón?
              </Text>
              <AppButton compact variant="danger" title="Sí, quitar" loading={working}
                disabled={!!busy} onPress={() => void remove(entry)} />
              <AppButton compact variant="outline" title="Cancelar" disabled={!!busy}
                onPress={() => setConfirmCode(null)} />
            </> : <>
              <AppButton compact variant="outline" icon="👁" title="Ver detalles"
                disabled={!!busy} onPress={() => setDetailCode(entry.codigo)} />
              <AppButton compact variant="secondary" title={coordinate ? 'Cambiar punto' : 'Ubicar en mapa'}
                disabled={!!busy} onPress={() => openLocator(entry.codigo, coordinate)} />
              <AppButton compact variant="outline" title={entry.activo ? 'Dar de baja' : 'Reactivar'}
                disabled={!!busy} loading={working} onPress={() => void toggleActive(entry)} />
              <AppButton compact variant="danger" title="Quitar" disabled={!!busy}
                onPress={() => setConfirmCode(entry.codigo)} />
            </>}
          </View>
        </Card>;
      }) : <EmptyState icon="👥" title="Sin vecinos en esta vista"
        description={codes.length
          ? 'Ningún vecino coincide con el filtro o la búsqueda. Cambia el filtro para ver todo el padrón.'
          : 'Agrega el primer vecino con DNI para que el conductor pueda escanear el QR de su documento.'} />}

    {visible.length > shown.length ? <AppButton variant="secondary"
      title={`Ver más vecinos (${(visible.length - shown.length).toLocaleString('es-PE')} restantes)`}
      onPress={() => setLimit((current) => current + PAGE_SIZE)} /> : null}

    <AppButton secondary title="Actualizar padrón" disabled={loading} onPress={() => void refresh()} />

    <Modal visible={!!detailEntry} transparent animationType="slide" statusBarTranslucent
      onRequestClose={() => setDetailCode(null)}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar detalle del vecino"
          style={StyleSheet.absoluteFill} onPress={() => setDetailCode(null)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll} contentContainerStyle={styles.sheetContent}>
            {detailEntry ? <>
              <View style={styles.detailHead}>
                <View style={[styles.entryIcon, !detailEntry.activo && styles.entryIconMuted]}>
                  <Text style={styles.entryEmoji}>🧑‍🌾</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text type="subtitle">{detailEntry.titular || 'Sin nombre registrado'}</Text>
                  <Text type="small" themeColor="textSecondary">
                    {detailEntry.dni ? `DNI ${detailEntry.dni}` : `Sin DNI · ${detailEntry.codigoVivienda || detailEntry.codigo}`}
                  </Text>
                </View>
                <Badge tone={detailEntry.activo ? 'green' : 'gray'} dot>
                  {detailEntry.activo ? 'Activo' : 'Inactivo'}
                </Badge>
              </View>

              <View style={styles.detailGrid}>
                <DetailRow label="Código" value={detailEntry.codigo} />
                <DetailRow label="DNI" value={detailEntry.dni || 'Sin DNI'} />
                {detailEntry.dniDeclarado && !detailEntry.dni
                  ? <DetailRow label="DNI declarado" value={detailEntry.dniDeclarado} /> : null}
                <DetailRow label="Nombre o familia" value={detailEntry.titular || 'Sin nombre registrado'} />
                <DetailRow label="Dirección" value={detailEntry.direccion || detailEntry.sector || 'Sin dirección'} />
                <DetailRow label="Sector" value={detailEntry.sector || 'Sin sector'} />
                {detailEntry.zona ? <DetailRow label="Zona" value={detailEntry.zona} /> : null}
                <DetailRow label="Ruta" value={detailRoute
                  ? `${detailRoute.code} · ${detailRoute.sector}`
                  : detailEntry.routeId ? detailEntry.routeId.replace('ruta-', 'RUTA ') : 'Sin ruta asignada'} />
                {detailEntry.codigoVivienda ? <DetailRow label="Código de vivienda" value={detailEntry.codigoVivienda} /> : null}
                {detailEntry.numeroPadron != null ? <DetailRow label="N° de padrón" value={String(detailEntry.numeroPadron)} /> : null}
                {detailEntry.habitantes != null ? <DetailRow label="Habitantes" value={String(detailEntry.habitantes)} /> : null}
                {detailEntry.celular ? <DetailRow label="Celular" value={detailEntry.celular} /> : null}
                {detailEntry.correo ? <DetailRow label="Correo" value={detailEntry.correo} /> : null}
                {detailEntry.tipoResiduos ? <DetailRow label="Tipo de residuos" value={detailEntry.tipoResiduos} /> : null}
                {detailEntry.tipoEstablecimiento ? <DetailRow label="Tipo de establecimiento" value={detailEntry.tipoEstablecimiento} /> : null}
                {detailEntry.participoAntes != null
                  ? <DetailRow label="Participó antes" value={detailEntry.participoAntes ? 'Sí' : 'No'} /> : null}
                {detailEntry.origen
                  ? <DetailRow label="Origen" value={ORIGIN_LABEL[detailEntry.origen] || detailEntry.origen} /> : null}
                <DetailRow label="Ubicación" value={detailCoordinate
                  ? `${detailCoordinate.latitude.toFixed(5)}, ${detailCoordinate.longitude.toFixed(5)} · ${nearestRouteForCoordinate(detailCoordinate).name}`
                  : 'Sin ubicación en el mapa'} />
              </View>

              <Text type="smallBold">Acumulado de recolección</Text>
              <View style={styles.entryMetrics}>
                <View style={styles.metric}>
                  <Text style={styles.metricValue}>{formatKg(detailFamily?.totalKg ?? 0)} kg</Text>
                  <Text style={styles.metricLabel}>acumulado</Text>
                </View>
                <View style={styles.metric}>
                  <Text style={styles.metricValue}>{formatPoints(detailFamily?.points ?? 0)}</Text>
                  <Text style={styles.metricLabel}>eco-puntos</Text>
                </View>
                <View style={styles.metric}>
                  <Text style={styles.metricValue}>{detailFamily?.deliveries ?? 0}</Text>
                  <Text style={styles.metricLabel}>entregas</Text>
                </View>
              </View>

              {detailFamily ? <View style={styles.detailGrid}>
                <DetailRow label="Última entrega" value={detailFamily.lastDelivery ? formatDetailDate(detailFamily.lastDelivery) : 'Sin entregas'} />
                <DetailRow label="Días sin recojo" value={detailFamily.daysSinceLast != null ? `${detailFamily.daysSinceLast} día(s)` : '—'} />
                <DetailRow label="Estado de recolección" value={COLLECTION_STATUS_LABEL[detailFamily.status] || detailFamily.status} />
                <DetailRow label="Promedio por entrega" value={`${formatKg(detailFamily.averageKg)} kg`} />
                <DetailRow label="Calidad del material"
                  value={`Limpio ${formatKg(detailFamily.cleanKg)} kg · Mezclado ${formatKg(detailFamily.mixedKg)} kg · Contaminado ${formatKg(detailFamily.contaminatedKg)} kg`} />
              </View> : null}

              {detailFamily?.byMaterial.length ? <>
                <Text type="smallBold">Materiales entregados</Text>
                <View style={styles.detailGrid}>
                  {detailFamily.byMaterial.map((item) => <View key={item.id} style={styles.detailItemRow}>
                    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                      <Text type="small">{item.label}</Text>
                      <Text type="small" themeColor="textSecondary">{item.deliveries} entrega(s)</Text>
                    </View>
                    <Text type="smallBold">{formatKg(item.kg)} kg</Text>
                  </View>)}
                </View>
              </> : null}

              <AppButton variant="secondary" title="Cerrar" onPress={() => setDetailCode(null)} />
            </> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>

    <Modal visible={!!locator} transparent animationType="slide" onRequestClose={() => { if (!busy) setLocator(null); }}>
      <View style={styles.modalOverlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar ubicación de la casa"
          style={StyleSheet.absoluteFill} onPress={() => { if (!busy) setLocator(null); }} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <ScrollView showsVerticalScrollIndicator={false} style={styles.sheetScroll} contentContainerStyle={styles.sheetContent}>
            <Text type="subtitle">Ubicar la casa en el mapa</Text>
            <Text type="small" themeColor="textSecondary">
              {locator?.codigo
                ? `Marca el punto de la casa de ${codes.find((item) => item.codigo === locator.codigo)?.titular || 'este vecino'}.`
                : 'Marca el punto de la casa del nuevo vecino. La ruta se asigna sola según la calle más cercana.'}
            </Text>
            <FleetMap selected={locator?.coordinate ?? null}
              onSelect={(coordinate) => setLocator((current) => current ? { ...current, coordinate } : current)} />
            <View style={styles.locationBox}>
              <Text style={styles.locationEmoji}>📍</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text type="smallBold">
                  {locator?.coordinate ? 'Casa marcada' : 'Aún no marcas la casa'}
                </Text>
                <Text type="small" themeColor="textSecondary">
                  {locator?.coordinate
                    ? `${locator.coordinate.latitude.toFixed(5)}, ${locator.coordinate.longitude.toFixed(5)}`
                    : 'Toca el mapa para colocar la casa sobre la vereda.'}
                </Text>
              </View>
            </View>
            {error ? <Notice error>{error}</Notice> : null}
            <AppButton icon="✅" title={busy ? 'Guardando…' : locator?.codigo ? 'Guardar ubicación' : 'Usar esta ubicación'}
              loading={!!busy} disabled={!locator?.coordinate} onPress={() => void saveLocation()} />
            <AppButton title="Cancelar" variant="outline" disabled={!!busy} onPress={() => setLocator(null)} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  form: { gap: 14 },
  fieldsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldWide: { flex: 1, minWidth: 220 },
  fieldDni: { flex: 1, minWidth: 170, maxWidth: 220 },
  fieldSmall: { flex: 1, minWidth: 130 },
  hint: { color: UI.muted, fontSize: 11, lineHeight: 16 },
  sectorChips: { gap: 6 },
  importCard: { gap: 12 },
  importActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  importPreview: {
    gap: 6, backgroundColor: UI.input, borderRadius: 14,
    borderWidth: 1, borderColor: UI.border, padding: 11,
  },
  locationBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input,
    borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 12,
  },
  locationIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  locationEmoji: { fontSize: 19, lineHeight: 25 },

  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  searchWrap: { flex: 1, minWidth: 240 },

  entryCard: { gap: 12 },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  entryIconMuted: { backgroundColor: UI.input },
  entryEmoji: { fontSize: 20, lineHeight: 26 },
  entryMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  entryCode: { color: UI.primaryDark, fontSize: 13, lineHeight: 18, fontWeight: '800', letterSpacing: 0.4 },
  entryMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 10 },
  metric: { flex: 1, minWidth: 100, gap: 1 },
  metricValue: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  metricLabel: { color: UI.muted, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },
  entryActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%', backgroundColor: UI.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: UI.border, paddingTop: 8,
  },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: UI.border, marginBottom: 6 },
  sheetScroll: { flexShrink: 1 },
  sheetContent: { paddingHorizontal: 18, paddingBottom: 18, gap: 12 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  detailGrid: { gap: 8, backgroundColor: UI.input, borderRadius: 14, borderWidth: 1, borderColor: UI.border, padding: 12 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  detailLabel: { minWidth: 110, color: UI.muted },
  detailValue: { flex: 1, textAlign: 'right', color: UI.ink },
  detailItemRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
});

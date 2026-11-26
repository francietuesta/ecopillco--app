import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { REAL_ROUTES } from '@/lib/route-catalog';
import {
  addSegregationEntry, loadSegregationRegistry, nextSegregationCode, removeSegregationEntry,
  setSegregationActive, type SegregationCode,
} from '@/lib/segregation';

const ALL = 'Todos';
const FILTERS = [ALL, 'Activos', 'Inactivos'];
const SECTORS = Array.from(new Set(REAL_ROUTES.map((route) => route.sector)));

/**
 * Panel administrativo del padrón de segregación en origen.
 *
 * Permite empadronar vecinos (con código automático o uno impreso), darlos de
 * baja temporalmente y quitarlos del padrón. Los códigos activos son los que el
 * conductor puede escanear al registrar una segregación.
 */
export function SegregationRegistry() {
  const [codes, setCodes] = useState<SegregationCode[]>([]);
  const [source, setSource] = useState<'supabase' | 'local' | 'demo'>('demo');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState(ALL);
  const [search, setSearch] = useState('');
  const [confirmCode, setConfirmCode] = useState<string | null>(null);
  const [draft, setDraft] = useState({ codigo: '', titular: '', sector: '' });

  const refresh = async () => {
    setLoading(true);
    const registry = await loadSegregationRegistry();
    setCodes(registry.codes);
    setSource(registry.source);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void loadSegregationRegistry().then((registry) => {
      if (!active) return;
      setCodes(registry.codes);
      setSource(registry.source);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const nextCode = nextSegregationCode(codes);
  const activeCount = codes.filter((item) => item.activo).length;
  const inactiveCount = codes.length - activeCount;
  const query = search.trim().toLowerCase();
  const visible = codes.filter((item) => {
    if (filter === 'Activos' && !item.activo) return false;
    if (filter === 'Inactivos' && item.activo) return false;
    if (!query) return true;
    return [item.codigo, item.titular, item.sector].some((value) => value.toLowerCase().includes(query));
  });

  const sourceNotice = source === 'supabase'
    ? 'Padrón oficial en Supabase (tabla codigos_segregacion). Los vecinos activos pueden escanear su código desde la app del conductor.'
    : source === 'local'
      ? 'Modo local: los cambios se guardaron en este dispositivo. Aplica la migración 202611240002_segregation_qr.sql para compartir el padrón con todos los celulares.'
      : 'Padrón de demostración: puedes agregar a los vecinos reales ahora; mientras la tabla no exista en Supabase, los cambios quedarán en este dispositivo.';

  const add = async () => {
    if (saving) return;
    setError(''); setNotice('');
    setSaving(true);
    try {
      const result = await addSegregationEntry(draft, codes);
      setCodes(result.codes);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setDraft({ codigo: '', titular: '', sector: '' });
      setNotice(`Vecino empadronado con el código ${result.entry.codigo}.${result.mode === 'local' ? ' Se guardó en este dispositivo.' : ''}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo empadronar al vecino.');
    } finally {
      setSaving(false);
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
        ? `${entry.codigo} quedó ${entry.activo ? 'dado de baja' : 'reactivado'}.`
        : `${entry.codigo} quedó ${entry.activo ? 'dado de baja' : 'reactivado'} en este dispositivo.`);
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
        ? `${entry.codigo} se quitó del padrón.`
        : `${entry.codigo} se quitó del padrón en este dispositivo.`);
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
      <Stat value={codes.length} label="empadronados" icon="👥" />
      <Stat value={activeCount} label="activos" icon="✅" />
      <Stat value={inactiveCount} label="dados de baja" icon="⏸" />
    </View>

    <SectionTitle action={<Badge tone="blue">{nextCode}</Badge>}>Empadronar vecino</SectionTitle>
    <Card style={styles.form}>
      <View style={styles.fieldsRow}>
        <View style={styles.fieldWide}>
          <Field label="Vecino o familia" icon="👤" value={draft.titular} maxLength={120}
            placeholder="Ej. Familia Quispe"
            onChangeText={(value) => setDraft((current) => ({ ...current, titular: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Sector o calle" icon="📍" value={draft.sector} maxLength={120}
            placeholder="Ej. Calle San Andrés · Av. Juan Velasco Alvarado"
            hint="El sector debe coincidir con la ruta que pasa por su casa."
            onChangeText={(value) => setDraft((current) => ({ ...current, sector: value }))} />
        </View>
        <View style={styles.fieldCode}>
          <Field label="Código de tarjeta" icon="#" value={draft.codigo} maxLength={20}
            placeholder={nextCode} hint="Déjalo vacío para asignarlo automáticamente."
            onChangeText={(value) => setDraft((current) => ({ ...current, codigo: value }))} />
        </View>
      </View>

      <View style={styles.sectorChips}>
        <Text type="small" themeColor="textSecondary">Sectores de las rutas:</Text>
        <Chips values={SECTORS} value={draft.sector}
          onChange={(sector) => setDraft((current) => ({ ...current, sector }))} />
      </View>

      <AppButton icon="➕" title={saving ? 'Empadronando…' : 'Agregar al padrón'}
        loading={saving} onPress={() => void add()} />
    </Card>

    <SectionTitle action={<Badge tone="gray">{visible.length} de {codes.length}</Badge>}>
      Vecinos empadronados
    </SectionTitle>

    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por nombre, código o sector" />
      </View>
      <Chips values={FILTERS} value={filter} onChange={setFilter} />
    </View>

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando el padrón" />
      : visible.length ? visible.map((entry) => {
        const working = busy === entry.codigo;
        return <Card key={entry.codigo} style={styles.entryCard}>
          <View style={styles.entryHead}>
            <View style={[styles.entryIcon, !entry.activo && styles.entryIconMuted]}>
              <Text style={styles.entryEmoji}>♻️</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={styles.entryCode}>{entry.codigo}</Text>
              <Text type="smallBold">{entry.titular || 'Sin titular registrado'}</Text>
              <Text type="small" themeColor="textSecondary">{entry.sector}</Text>
            </View>
            <Badge tone={entry.activo ? 'green' : 'gray'} dot>{entry.activo ? 'Activo' : 'Inactivo'}</Badge>
          </View>

          <View style={styles.entryActions}>
            {confirmCode === entry.codigo ? <>
              <Text type="small" themeColor="textSecondary">¿Quitar a este vecino del padrón?</Text>
              <AppButton compact variant="danger" title="Sí, quitar" loading={working}
                disabled={!!busy} onPress={() => void remove(entry)} />
              <AppButton compact variant="outline" title="Cancelar" disabled={!!busy}
                onPress={() => setConfirmCode(null)} />
            </> : <>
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
          : 'Agrega el primer vecino empadronado para que el conductor pueda escanear su código de segregación.'} />}

    <AppButton secondary title="Actualizar padrón" disabled={loading} onPress={() => void refresh()} />
  </>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },

  form: { gap: 14 },
  fieldsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldWide: { flex: 1, minWidth: 240 },
  fieldCode: { flex: 1, minWidth: 180, maxWidth: 260 },
  sectorChips: { gap: 6 },

  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  searchWrap: { flex: 1, minWidth: 240 },

  entryCard: { gap: 12 },
  entryHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  entryIconMuted: { backgroundColor: UI.input },
  entryEmoji: { fontSize: 20, lineHeight: 26 },
  entryCode: { color: UI.primaryDark, fontSize: 13, lineHeight: 18, fontWeight: '800', letterSpacing: 0.4 },
  entryActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
});

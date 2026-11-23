import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { assignedDemoRoute, DEMO_ROUTES, type DemoRoute } from '@/lib/georeferencing';
import { formatKg } from '@/lib/field-records';
import { useSession } from '@/lib/session';
import {
  WEIGHT_UNITS, fetchWeighings, formatWeighingTotal, localDateKey, pendingWeighings, round2,
  saveWeighing, summarizeWeighings, syncPendingWeighings, unitFactor, unitShort, weighingsForToday,
  weightInKg, type WeightUnit, type WeighingRecord,
} from '@/lib/weighing';

const SECTORS = Array.from(new Set(DEMO_ROUTES.map((route) => route.sector)));

function parseDecimal(raw: string): number {
  const normalized = raw.trim().replace(/\s/g, '').replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

function decimalText(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded).replace('.', ',');
}

type FormProps = {
  todayTotalKg: number;
  todayCount: number;
  onCancel: () => void;
  onSaved?: (result: { synced: boolean; kg: number }) => void;
};

export function WeighingForm({ todayTotalKg, todayCount, onCancel, onSaved }: FormProps) {
  const { profile } = useSession();
  const assignedRoute = useMemo(() => assignedDemoRoute(profile?.id || ''), [profile?.id]);
  const [routeId, setRouteId] = useState(assignedRoute.id);
  const [sector, setSector] = useState(assignedRoute.sector);
  const [unit, setUnit] = useState<WeightUnit>('kg');
  const [weight, setWeight] = useState('');
  const [linkUser, setLinkUser] = useState(false);
  const [userCode, setUserCode] = useState('');
  const [userName, setUserName] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const route: DemoRoute = DEMO_ROUTES.find((item) => item.id === routeId) || assignedRoute;
  const typed = parseDecimal(weight);
  const hasWeight = typed > 0;
  const kg = hasWeight ? weightInKg(typed, unit) : 0;
  const validWeight = kg > 0 && kg <= 100000;
  const projectedTotal = round2(todayTotalKg + (validWeight ? kg : 0));

  const clearFeedback = () => { setError(''); setStatus(''); };

  const selectRoute = (next: DemoRoute) => {
    if (busy) return;
    setRouteId(next.id);
    setSector(next.sector);
    clearFeedback();
  };

  const changeUnit = (next: WeightUnit) => {
    if (busy || next === unit) return;
    if (hasWeight) {
      const converted = weightInKg(typed, unit) / unitFactor(next);
      setWeight(decimalText(converted));
    }
    setUnit(next);
    clearFeedback();
  };

  const requestConfirmation = () => {
    if (busy) return;
    if (!sector.trim()) { setError('Indica el sector o zona donde realizaste el pesaje.'); return; }
    if (!hasWeight) { setError('Ingresa el peso total recolectado antes de continuar.'); return; }
    if (!validWeight) { setError('El peso debe ser mayor a 0 kg y como máximo 100 000 kg.'); return; }
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    setError('');
    setStatus('');
    setConfirming(true);
  };

  const confirmWeighing = async () => {
    if (busy || !profile) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const result = await saveWeighing({
        conductor_id: profile.id,
        conductor_nombre: profile.name,
        ruta_id: route.id,
        ruta_nombre: route.name,
        sector: sector.trim(),
        usuario_codigo: linkUser ? userCode.trim() : '',
        usuario_nombre: linkUser ? userName.trim() : '',
        peso_kg: kg,
        peso_ingresado: round2(typed),
        unidad: unit,
      });
      setStatus(result.synced
        ? `✓ ${formatKg(kg)} kg registrados en Supabase para tu jornada de hoy.`
        : `✓ ${formatKg(kg)} kg guardados en este dispositivo. Se sincronizarán cuando la tabla registros_pesaje y la conexión estén disponibles.`);
      setWeight('');
      setUserCode('');
      setUserName('');
      setConfirming(false);
      onSaved?.({ synced: result.synced, kg });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar el pesaje. Inténtalo nuevamente.');
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (confirming) {
    return <Card>
      <View style={styles.heading}>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone="green">Paso 2 de 2 · Confirmación</Badge>
          <Text type="subtitle">Confirma el pesaje</Text>
          <Text type="small" themeColor="textSecondary">Revisa los datos con el conductor antes de guardar.</Text>
        </View>
        <View style={styles.stepIcon}><Text style={styles.stepIconText}>✓</Text></View>
      </View>

      <View style={styles.confirmBox}>
        <ConfirmRow label="Sector" value={sector.trim()} />
        <ConfirmRow label="Ruta" value={`${route.name} · ${route.truck}`} />
        <ConfirmRow label="Usuario del programa" value={linkUser
          ? [userCode.trim(), userName.trim()].filter(Boolean).join(' · ') || 'Vecino empadronado'
          : 'Sin asociar (opcional)'} />
        <ConfirmRow label="Peso ingresado" value={`${decimalText(typed)} ${unitShort(unit)}`} />
        <View style={styles.confirmDivider} />
        <View style={styles.totalRow}>
          <View style={{ flex: 1 }}>
            <Text type="smallBold">Peso total del pesaje</Text>
            <Text type="small" themeColor="textSecondary">{formatKg(kg)} kg normalizados</Text>
          </View>
          <Text style={styles.totalValue}>{formatWeighingTotal(kg)}</Text>
        </View>
      </View>

      <View style={styles.journeyBox}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">Total de tu jornada</Text>
          <Text type="small" themeColor="textSecondary">Incluye este pesaje y {todayCount} registro(s) de hoy.</Text>
        </View>
        <Text style={styles.journeyValue}>{formatWeighingTotal(projectedTotal)}</Text>
      </View>

      <Notice>Verifica el peso antes de confirmar: el registro quedará asociado a tu usuario y a la fecha de hoy.</Notice>
      {error ? <Notice error>{error}</Notice> : null}

      <AppButton title="Confirmar y registrar" loading={busy} onPress={() => void confirmWeighing()} />
      <AppButton secondary title="Volver y corregir" disabled={busy} onPress={() => setConfirming(false)} />
    </Card>;
  }

  return <>
    <Card>
      <View style={styles.heading}>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone="green">Control de pesaje · Conductor</Badge>
          <Text type="subtitle">Registrar pesaje</Text>
          <Text type="small" themeColor="textSecondary">{route.name} · {route.truck} · {route.sector}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar control de pesaje" onPress={onCancel}
          hitSlop={8} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable>
      </View>

      <Text type="smallBold">1. Sector de recolección</Text>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {SECTORS.map((item) => {
          const active = sector.trim() === item.trim();
          return <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: active }}
            aria-checked={active} disabled={busy} onPress={() => { setSector(item); clearFeedback(); }}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}>
            <Text type="smallBold" style={{ color: active ? UI.surface : UI.muted }}>{item}</Text>
          </Pressable>;
        })}
      </View>
      <Field label="Sector o zona" placeholder="Sector o zona de recolección" value={sector} maxLength={120}
        editable={!busy} onChangeText={(value) => { setSector(value); clearFeedback(); }} />

      <Text type="smallBold">Ruta asignada</Text>
      <Text type="small" themeColor="textSecondary">Usa la ruta asignada o una ruta simulada de tu jornada.</Text>
      <View accessibilityRole="radiogroup" style={styles.routeList}>
        {DEMO_ROUTES.map((item) => {
          const active = routeId === item.id;
          const assigned = item.id === assignedRoute.id;
          return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
            aria-checked={active} accessibilityLabel={`${item.name}, camión ${item.truck}${assigned ? ', ruta asignada' : ''}`}
            disabled={busy} onPress={() => selectRoute(item)}
            style={({ pressed }) => [styles.route, active && styles.routeActive, pressed && styles.pressed]}>
            <View style={[styles.routeDot, { backgroundColor: item.color }]} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text type="smallBold" style={{ color: active ? 'UI.primaryDark' : UI.ink }}>{item.name} · {item.truck}</Text>
              <Text style={styles.routeDetail} numberOfLines={1}>{item.sector}</Text>
            </View>
            {assigned ? <Badge tone="green">Asignada</Badge> : null}
            {active ? <View style={styles.radio}><View style={styles.radioInner} /></View> : null}
          </Pressable>;
        })}
      </View>
    </Card>

    <Card>
      <View style={styles.weightHead}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">2. Peso total recolectado</Text>
          <Text type="small" themeColor="textSecondary">Escribe la cifra del ticket de balanza.</Text>
        </View>
        <Badge tone={validWeight ? 'green' : 'gray'}>{validWeight ? 'Válido' : 'Pendiente'}</Badge>
      </View>

      <View style={styles.bigInputRow}>
        <TextInput accessibilityLabel="Peso total recolectado" aria-label="Peso total recolectado"
          placeholder="0" placeholderTextColor="#94A3B8" keyboardType="decimal-pad" inputMode="decimal"
          value={weight} editable={!busy} maxLength={12} selectTextOnFocus
          onChangeText={(value) => { setWeight(value.replace(/[^0-9.,]/g, '')); clearFeedback(); }}
          style={styles.bigInput} />
        <Text style={styles.bigUnit}>{unitShort(unit)}</Text>
      </View>

      <Text type="smallBold">Unidad de balanza</Text>
      <View accessibilityRole="radiogroup" style={styles.units}>
        {WEIGHT_UNITS.map((item) => {
          const active = unit === item.id;
          return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }}
            aria-checked={active} accessibilityLabel={`${item.label}, ${item.hint}`} disabled={busy}
            onPress={() => changeUnit(item.id)}
            style={({ pressed }) => [styles.unit, active && styles.unitActive, pressed && styles.pressed]}>
            <Text type="smallBold" style={{ color: active ? UI.surface : UI.ink }}>{item.short}</Text>
            <Text style={[styles.unitDetail, active && { color: UI.surface }]}>{item.label}</Text>
          </Pressable>;
        })}
      </View>
      <Text type="small" style={styles.help}>
        {unit === 'kg' ? 'El peso se guarda directamente en kilogramos.'
          : hasWeight ? `${decimalText(typed)} ${unitShort(unit)} = ${formatKg(kg)} kg. El sistema guarda siempre el total en kg.`
            : 'El sistema convierte y guarda siempre el total en kilogramos.'}
      </Text>
      {hasWeight && !validWeight ? <Notice error>El peso debe ser mayor a 0 kg y máximo 100 000 kg.</Notice> : null}
    </Card>

    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: linkUser }}
        aria-expanded={linkUser} disabled={busy} onPress={() => { setLinkUser((value) => !value); clearFeedback(); }}
        style={({ pressed }) => [styles.userToggle, pressed && styles.pressed]}>
        <View style={[styles.userIcon, linkUser && styles.userIconActive]}>
          <Text style={[styles.userIconText, linkUser && { color: UI.surface }]}>◎</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">3. Usuario del programa (opcional)</Text>
          <Text type="small" themeColor="textSecondary">Asocia el pesaje a un vecino empadronado.</Text>
        </View>
        <Text style={styles.userChevron}>{linkUser ? '−' : '+'}</Text>
      </Pressable>

      {linkUser ? <>
        <Field label="DNI o código del usuario" placeholder="Ej. 41234567 / ECO-0123" value={userCode}
          maxLength={40} editable={!busy} autoCapitalize="characters"
          onChangeText={(value) => { setUserCode(value); clearFeedback(); }} />
        <Field label="Nombre del usuario (opcional)" placeholder="Nombre del vecino empadronado" value={userName}
          maxLength={120} editable={!busy} onChangeText={(value) => { setUserName(value); clearFeedback(); }} />
        <Text type="small" style={styles.help}>
          Déjalo vacío si el pesaje corresponde a la vía pública o a un usuario no empadronado.
        </Text>
      </> : null}
    </Card>

    <Card>
      <View style={styles.summaryHead}>
        <Text type="smallBold">4. Resumen y validación</Text>
        <Badge tone={validWeight && sector.trim() ? 'green' : 'gray'}>{validWeight && sector.trim() ? 'Listo' : 'Pendiente'}</Badge>
      </View>
      <SummaryRow label="Sector" value={sector.trim() || 'Sin sector'} />
      <SummaryRow label="Ruta" value={`${route.name} · ${route.truck}`} />
      <SummaryRow label="Usuario" value={linkUser
        ? [userCode.trim(), userName.trim()].filter(Boolean).join(' · ') || 'Vecino empadronado'
        : 'Sin asociar'} />
      <SummaryRow label="Peso" value={validWeight ? `${formatWeighingTotal(kg)} (${decimalText(typed)} ${unitShort(unit)})` : '— kg'} />
      <View style={styles.journeyBox}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">Total recolectado hoy</Text>
          <Text type="small" themeColor="textSecondary">Incluye este pesaje y los ya registrados.</Text>
        </View>
        <Text style={styles.journeyValue}>{formatWeighingTotal(projectedTotal)}</Text>
      </View>

      {error ? <Notice error>{error}</Notice> : null}
      {status ? <Notice>{status}</Notice> : null}
      <AppButton title="Registrar Pesaje" onPress={requestConfirmation} disabled={!validWeight || !sector.trim()} />
      <Text type="small" style={styles.help}>
        Antes de guardar verás una confirmación con el total de tu jornada. El pesaje se guarda en Supabase
        (<Text type="smallBold">registros_pesaje</Text>) con tu ID de conductor y la fecha actual.
      </Text>
    </Card>
  </>;
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.confirmRow}>
    <Text type="small" themeColor="textSecondary">{label}</Text>
    <Text type="smallBold" style={styles.confirmValue}>{value}</Text>
  </View>;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.summaryRow}>
    <Text type="small" themeColor="textSecondary">{label}</Text>
    <Text type="smallBold" style={styles.summaryValue}>{value}</Text>
  </View>;
}

export function WeighingControl() {
  const { profile } = useSession();
  const load = useCallback(() => fetchWeighings(profile?.id), [profile?.id]);
  const { data: remote, loading, error, refresh } = useRemoteData(load, []);
  const [pending, setPending] = useState<WeighingRecord[]>([]);
  const [syncing, setSyncing] = useState(true);
  const [syncMessage, setSyncMessage] = useState('');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    let active = true;
    void syncPendingWeighings()
      .then(async (synced) => {
        const queued = await pendingWeighings();
        if (!active) return;
        setPending(queued);
        if (synced > 0) {
          setSyncMessage(`✓ ${synced} pesaje(s) pendiente(s) sincronizado(s) con Supabase.`);
          refresh();
        }
      })
      .catch(() => { if (active) setSyncing(false); })
      .finally(() => { if (active) setSyncing(false); });
    return () => { active = false; };
  }, [refresh]);

  const refreshLocal = async () => {
    setPending(await pendingWeighings());
    refresh();
  };

  const retrySync = async () => {
    setSyncing(true); setSyncMessage('');
    try {
      const synced = await syncPendingWeighings();
      setPending(await pendingWeighings());
      setSyncMessage(synced > 0
        ? `✓ ${synced} pesaje(s) sincronizado(s) con Supabase.`
        : 'Aún no hay conexión o falta la migración registros_pesaje. Los pesajes siguen guardados en este dispositivo.');
      if (synced > 0) refresh();
    } finally {
      setSyncing(false);
    }
  };

  const merged = [
    ...pending,
    ...remote.filter((record) => !pending.some((queued) => queued.id === record.id)),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = weighingsForToday(merged, localDateKey());
  const summary = summarizeWeighings(today);

  return <>
    <Card>
      <View style={styles.heading}>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone="green">Control de pesaje · Conductor</Badge>
          <Text type="subtitle">Control de Pesaje</Text>
          <Text type="small" themeColor="textSecondary">
            Registra el peso total por parada con sector, ruta y usuario del programa.
          </Text>
        </View>
        <View style={styles.scaleBadge}><Text style={styles.scaleIcon}>⚖</Text></View>
      </View>

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricNumber}>{formatKg(summary.totalKg)}</Text>
          <Text type="small" themeColor="textSecondary">kg hoy</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricNumber}>{summary.count}</Text>
          <Text type="small" themeColor="textSecondary">pesajes</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricNumber}>{summary.sectors}</Text>
          <Text type="small" themeColor="textSecondary">sectores</Text>
        </View>
      </View>

      {loading && !merged.length ? <ActivityIndicator color={UI.primary} /> : null}
      {syncMessage ? <Notice>{syncMessage}</Notice> : null}
      {pending.length ? <Notice>{pending.length} pesaje(s) guardado(s) en este dispositivo, pendiente(s) de sincronizar con Supabase.</Notice> : null}
      {error ? <Notice error>No pudimos consultar los pesajes de Supabase. Los nuevos se guardarán localmente hasta aplicar la migración registros_pesaje o recuperar la conexión.</Notice> : null}
      {pending.length || error ? <AppButton secondary title="Reintentar sincronización" loading={syncing} onPress={() => void retrySync()} /> : null}

      <AppButton title="Abrir Control de Pesaje  →" onPress={() => setShowForm(true)} />

      {today.length ? <View style={styles.recent}>
        <Text type="smallBold">Pesajes de hoy</Text>
        {today.slice(0, 4).map((record, index) => <View key={record.id} style={[styles.recentRow, index > 0 && styles.recentDivider]}>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text type="smallBold" numberOfLines={1}>{record.sector}</Text>
            <Text type="small" numberOfLines={1} style={styles.recentDetail}>
              {record.ruta_nombre}{record.usuario_nombre || record.usuario_codigo
                ? ` · ${[record.usuario_codigo, record.usuario_nombre].filter(Boolean).join(' ')}` : ''}
            </Text>
          </View>
          {record.pending ? <Badge tone="amber">Pendiente</Badge> : null}
          <Text type="smallBold" style={styles.recentKg}>{formatWeighingTotal(record.peso_kg)}</Text>
        </View>)}
      </View> : <Text type="small" themeColor="textSecondary">
        Aún no registras pesajes hoy. Abre el control para guardar el primero.
      </Text>}
    </Card>

    <Modal visible={showForm} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowForm(false)}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <WeighingForm
            todayTotalKg={summary.totalKg}
            todayCount={summary.count}
            onCancel={() => setShowForm(false)}
            onSaved={() => { void refreshLocal(); }}
          />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  closeText: { fontSize: 18, lineHeight: 22, color: UI.ink, fontWeight: '700' },
  scaleBadge: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  scaleIcon: { fontSize: 25, lineHeight: 32, color: UI.primary },
  stepIcon: { width: 44, height: 44, borderRadius: 16, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  stepIconText: { fontSize: 22, lineHeight: 28, color: UI.surface, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: 'UI.input', borderWidth: 1, borderColor: UI.border, justifyContent: 'center' },
  chipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  routeList: { gap: 8 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: UI.border, backgroundColor: 'UI.input' },
  routeActive: { borderColor: UI.primary, backgroundColor: UI.tint },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  routeDetail: { fontSize: 11, lineHeight: 15, color: UI.muted, fontWeight: '600' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: UI.primary },
  weightHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bigInputRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: UI.border, borderRadius: 16, backgroundColor: 'UI.input', paddingHorizontal: 16, paddingVertical: 8 },
  bigInput: { flex: 1, minHeight: 88, fontSize: 46, lineHeight: 56, fontWeight: '800', color: UI.ink, textAlign: 'center', letterSpacing: -1 },
  bigUnit: { fontSize: 20, lineHeight: 28, fontWeight: '800', color: 'UI.primaryDark' },
  units: { flexDirection: 'row', gap: 8 },
  unit: { flex: 1, minHeight: 58, borderRadius: 14, borderWidth: 1.5, borderColor: UI.border, backgroundColor: 'UI.input', alignItems: 'center', justifyContent: 'center', gap: 1 },
  unitActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  unitDetail: { fontSize: 10, lineHeight: 14, fontWeight: '600', color: UI.muted },
  help: { color: UI.muted, fontSize: 11, lineHeight: 16 },
  userToggle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  userIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F1F5FA', alignItems: 'center', justifyContent: 'center' },
  userIconActive: { backgroundColor: UI.primary },
  userIconText: { fontSize: 20, lineHeight: 26, color: UI.muted, fontWeight: '700' },
  userChevron: { fontSize: 24, lineHeight: 28, color: UI.muted, fontWeight: '700' },
  summaryHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 10 },
  summaryValue: { flex: 1, textAlign: 'right' },
  journeyBox: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.tint, borderRadius: 16, padding: 14 },
  journeyValue: { fontSize: 22, lineHeight: 28, fontWeight: '800', color: 'UI.primaryDark', letterSpacing: -0.4 },
  confirmBox: { backgroundColor: 'UI.input', borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 14, gap: 10 },
  confirmRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  confirmValue: { flex: 1, textAlign: 'right' },
  confirmDivider: { height: 1, backgroundColor: UI.border },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  totalValue: { fontSize: 25, lineHeight: 32, fontWeight: '800', color: 'UI.primaryDark', letterSpacing: -0.5 },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, backgroundColor: 'UI.input', borderRadius: 12, padding: 10, gap: 2 },
  metricNumber: { fontSize: 23, lineHeight: 30, fontWeight: '800', color: UI.ink, letterSpacing: -0.5 },
  recent: { gap: 8, paddingTop: 4 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  recentDivider: { borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 8 },
  recentDetail: { color: UI.muted, fontSize: 11, lineHeight: 16 },
  recentKg: { color: 'UI.primaryDark' },
  modalScreen: { flex: 1, backgroundColor: UI.background },
  modalContent: { padding: 16, paddingBottom: 32, gap: 16 },
  pressed: { opacity: 0.75 },
});

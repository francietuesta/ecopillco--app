import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { loadTeam, type TeamMember } from '@/lib/operations-team';
import { dispatchReport, fetchFieldAccounts, type FieldAccount, type Report } from '@/lib/reports';
import { useSession } from '@/lib/session';

const URGENCIES: { id: 'alta' | 'media' | 'baja'; label: string; tone: 'red' | 'amber' | 'green' }[] = [
  { id: 'alta', label: 'Alta', tone: 'red' },
  { id: 'media', label: 'Media', tone: 'amber' },
  { id: 'baja', label: 'Baja', tone: 'green' },
];

export function urgencyMeta(value?: string) {
  return URGENCIES.find((item) => item.id === value) ?? URGENCIES[1];
}

/**
 * Despacho real de una alerta: urgencia, cuadrilla, vehículo, responsable y
 * nota. Se conserva el botón anterior de "Marcar atendido" para no cambiar el
 * flujo existente.
 */
export function ReportDispatchButton({ report, onDone }: { report: Report; onDone?: () => void }) {
  const { profile } = useSession();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [accounts, setAccounts] = useState<FieldAccount[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [asignadoId, setAsignadoId] = useState<string | null>(report.asignado_usuario_id ?? null);
  const [urgencia, setUrgencia] = useState<'alta' | 'media' | 'baja'>(report.urgencia ?? 'media');
  const [cuadrilla, setCuadrilla] = useState(report.cuadrilla ?? '');
  const [vehiculo, setVehiculo] = useState(report.vehiculo ?? '');
  const [asignadoA, setAsignadoA] = useState(report.asignado_a ?? '');
  const [nota, setNota] = useState(report.nota_despacho ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const openPanel = async () => {
    setOpen(true);
    setError('');
    setSuccess('');
    if (members.length && accounts.length) return;
    setLoadingTeam(true);
    try {
      const [teamResult, accountResult] = await Promise.allSettled([
        loadTeam(),
        fetchFieldAccounts(),
      ]);
      if (teamResult.status === 'fulfilled') {
        setMembers(teamResult.value.members.filter((member) => member.activo));
      }
      if (accountResult.status === 'fulfilled') {
        setAccounts(accountResult.value);
      }
      if (teamResult.status === 'rejected' && accountResult.status === 'rejected') {
        setError('No pudimos cargar el equipo. Puedes escribir la cuadrilla a mano.');
      }
    } finally {
      setLoadingTeam(false);
    }
  };

  const chooseMember = (member: TeamMember) => {
    setAsignadoA(member.nombre);
    setCuadrilla(member.rol === 'auxiliar' ? cuadrilla : member.nombre);
    setVehiculo(member.vehiculo);
    setAsignadoId(null);
  };

  const chooseAccount = (account: FieldAccount) => {
    setAsignadoId(account.id);
    setAsignadoA(account.nombre);
    if (!cuadrilla.trim()) setCuadrilla(account.rol === 'cuadrilla' ? account.nombre : '');
  };

  const submit = async () => {
    if (saving) return;
    if (!cuadrilla.trim() && !asignadoA.trim()) {
      setError('Selecciona o escribe la cuadrilla que atenderá el reporte.');
      return;
    }
    setSaving(true); setError(''); setSuccess('');
    try {
      await dispatchReport(report.id, {
        urgencia,
        cuadrilla: cuadrilla || asignadoA,
        vehiculo,
        asignadoA,
        asignadoId,
        nota,
        descripcion: report.descripcion,
        despachadoPor: profile?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profile.id)
          ? profile.id
          : null,
      });
      setSuccess('Reporte despachado. La cuadrilla ya tiene la asignación.');
      onDone?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos despachar el reporte.');
    } finally {
      setSaving(false);
    }
  };

  const dispatched = Boolean(report.despachado_en);

  return <>
    <AppButton compact variant="outline" icon="🚚"
      title={dispatched ? 'Ver despacho' : 'Despachar'}
      onPress={() => void openPanel()} />

    <Modal visible={open} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setOpen(false); }}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Módulo 5 · despacho</Badge>
              <Text type="title">{dispatched ? 'Despacho del reporte' : 'Despachar reporte'}</Text>
              <Text type="small" themeColor="textSecondary" numberOfLines={3}>{report.descripcion}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar despacho" disabled={saving}
              onPress={() => setOpen(false)} style={styles.close}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}
          {success ? <Notice success>{success}</Notice> : null}

          {dispatched ? <Card style={styles.summary}>
            <View style={styles.summaryRow}><Text type="smallBold">Urgencia</Text><Badge tone={urgencyMeta(report.urgencia).tone}>{urgencyMeta(report.urgencia).label}</Badge></View>
            <View style={styles.summaryRow}><Text type="smallBold">Cuadrilla</Text><Text type="small">{report.cuadrilla || 'Sin cuadrilla'}</Text></View>
            <View style={styles.summaryRow}><Text type="smallBold">Vehículo</Text><Text type="small">{report.vehiculo || 'Sin unidad'}</Text></View>
            <View style={styles.summaryRow}><Text type="smallBold">Responsable</Text><Text type="small">{report.asignado_a || 'Sin responsable'}</Text></View>
            {report.nota_despacho ? <Text type="small" themeColor="textSecondary">{report.nota_despacho}</Text> : null}
            {report.despachado_en ? <Text type="small" themeColor="textSecondary">Despachado: {new Date(report.despachado_en).toLocaleString('es-PE')}</Text> : null}
          </Card> : null}

          <View style={styles.group}>
            <Text type="smallBold">Urgencia</Text>
            <Chips values={URGENCIES.map((item) => item.label)} value={urgencyMeta(urgencia).label}
              onChange={(label) => {
                const next = URGENCIES.find((item) => item.label === label);
                if (next) setUrgencia(next.id);
              }} />
          </View>

          <View style={styles.group}>
            <Text type="smallBold">Cuadrilla o responsable</Text>
            {loadingTeam ? <Text type="small" themeColor="textSecondary">Cargando equipo…</Text> : null}
            {members.length ? <View style={styles.memberGrid}>
              {members.map((member) => {
                const active = asignadoA === member.nombre;
                return <Pressable key={member.id} accessibilityRole="button" accessibilityState={{ selected: active }}
                  onPress={() => chooseMember(member)}
                  style={[styles.member, active && styles.memberActive]}>
                  <Text type="small" style={[styles.memberName, active && styles.memberNameActive]} numberOfLines={1}>
                    {member.nombre}
                  </Text>
                  <Text type="small" style={[styles.memberDetail, active && styles.memberNameActive]} numberOfLines={1}>
                    {member.vehiculo}
                  </Text>
                </Pressable>;
              })}
            </View> : null}
            {accounts.length ? <View style={styles.group}>
              <Text type="smallBold">Cuenta que recibirá el aviso</Text>
              <Text type="small" themeColor="textSecondary">
                Si eliges una cuenta, solo esa persona recibe la notificación del despacho.
              </Text>
              <View style={styles.memberGrid}>
                {accounts.map((account) => {
                  const active = asignadoId === account.id;
                  return <Pressable key={account.id} accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => chooseAccount(account)}
                    style={[styles.member, active && styles.memberActive]}>
                    <Text type="small" style={[styles.memberName, active && styles.memberNameActive]} numberOfLines={1}>
                      {account.nombre}
                    </Text>
                    <Text type="small" style={[styles.memberDetail, active && styles.memberNameActive]} numberOfLines={1}>
                      {account.rol === 'cuadrilla' ? 'Cuadrilla' : 'Conductor'}
                    </Text>
                  </Pressable>;
                })}
              </View>
              {asignadoId ? <AppButton compact variant="secondary" title="Quitar cuenta asignada"
                onPress={() => setAsignadoId(null)} /> : null}
            </View> : null}
            <Field label="Nombre de la cuadrilla" value={cuadrilla} onChangeText={setCuadrilla}
              placeholder="Ej. Cuadrilla RUTA I" maxLength={120} editable={!saving} />
            <Field label="Responsable" value={asignadoA} onChangeText={setAsignadoA}
              placeholder="Nombre del conductor o supervisor" maxLength={150} editable={!saving} />
            <Field label="Vehículo / unidad" value={vehiculo} onChangeText={setVehiculo}
              placeholder="Ej. HINNO EAF-022" maxLength={120} editable={!saving} />
          </View>

          <Field label="Nota de despacho (opcional)" multiline value={nota} onChangeText={setNota}
            placeholder="Indicaciones para la cuadrilla, acceso o prioridad" maxLength={600} editable={!saving} />

          <AppButton title={saving ? 'Despachando…' : dispatched ? 'Actualizar despacho' : 'Despachar reporte'}
            loading={saving} disabled={saving} onPress={() => void submit()} />
          <AppButton variant="secondary" title="Cerrar" disabled={saving} onPress={() => setOpen(false)} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },
  content: { padding: 18, paddingBottom: 32, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  close: { width: 42, height: 42, borderRadius: 21, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: UI.muted },
  summary: { gap: 8, backgroundColor: UI.tint, borderColor: UI.tintStrong },
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  group: { gap: 8 },
  memberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  member: { flexGrow: 1, flexBasis: 180, minWidth: 160, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.surface, gap: 2 },
  memberActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  memberName: { color: UI.ink, fontSize: 12.5, lineHeight: 17, fontWeight: '800' },
  memberNameActive: { color: '#FFFFFF' },
  memberDetail: { color: UI.muted, fontSize: 11, lineHeight: 15, fontWeight: '600' },
});

import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import {
  loadTeam, removeTeamMember, saveTeamMember, setTeamMemberActive, teamDraftFrom, teamRoleMeta,
  TEAM_ROLES, validateTeamDraft,
  type TeamDraft, type TeamMember, type TeamSource,
} from '@/lib/operations-team';

const FILTERS = ['Todos', 'Titulares', 'Auxiliares', 'Inactivos'];

const EMPTY_DRAFT: TeamDraft = { nombre: '', celular: '', vehiculo: '', rol: 'titular' };

/**
 * Registro del equipo operativo del distrito: titulares y auxiliares con su
 * celular y el vehículo que operan. Se administra desde la pestaña Equipo y no
 * depende de que la persona tenga una cuenta en la aplicación.
 */
export function OperationsTeam() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [source, setSource] = useState<TeamSource>('demo');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<TeamDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const reload = async () => {
    setLoading(true);
    const result = await loadTeam();
    setMembers(result.members);
    setSource(result.source);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    void loadTeam()
      .then((result) => {
        if (!active) return;
        setMembers(result.members);
        setSource(result.source);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const total = members.length;
  const activeCount = members.filter((member) => member.activo).length;
  const titularCount = members.filter((member) => member.rol !== 'auxiliar').length;
  const auxiliaryCount = members.filter((member) => member.rol !== 'titular').length;
  const vehicleCount = new Set(members.map((member) => member.vehiculo.trim().toLowerCase()).filter(Boolean)).size;

  const query = search.trim().toLowerCase();
  const visible = useMemo(() => members.filter((member) => {
    if (filter === 'Titulares' && member.rol === 'auxiliar') return false;
    if (filter === 'Auxiliares' && member.rol === 'titular') return false;
    if (filter === 'Inactivos' && member.activo) return false;
    if (!query) return true;
    return [member.nombre, member.celular, member.vehiculo, teamRoleMeta(member.rol).label]
      .some((value) => value.toLowerCase().includes(query));
  }), [members, filter, query]);

  const sourceNotice = source === 'supabase'
    ? 'Equipo operativo guardado en Supabase (tabla equipo_operativo). Está disponible para todos los administradores.'
    : source === 'local'
      ? 'Modo local: los cambios se guardaron en este dispositivo. Aplica la migración 202611260003_operations_team.sql para compartirlos con todos los administradores.'
      : 'Equipo inicial precargado. Puedes editar a estas personas y agregar al resto de la cuadrilla; luego aplica la migración 202611260003_operations_team.sql para guardarlo en Supabase.';

  const startEdit = (member: TeamMember) => {
    if (saving || busy) return;
    setEditingId(member.id);
    setDraft(teamDraftFrom(member));
    setError('');
    setNotice('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setError('');
  };

  const save = async () => {
    if (saving) return;
    const problem = validateTeamDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await saveTeamMember(editingId, draft, members);
      setMembers(result.members);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `✓ ${result.member.nombre} se guardó en Supabase.`
        : `✓ ${result.member.nombre} se guardó en este dispositivo. Se sincronizará cuando la tabla equipo_operativo esté disponible.`);
      setEditingId(null);
      setDraft(EMPTY_DRAFT);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo guardar al integrante.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (member: TeamMember) => {
    if (busy || saving) return;
    setBusy(member.id); setError(''); setNotice('');
    try {
      const result = await setTeamMemberActive(member.id, !member.activo, members);
      setMembers(result.members);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `${member.nombre} quedó ${member.activo ? 'dado de baja' : 'reactivado'}.`
        : `${member.nombre} quedó ${member.activo ? 'dado de baja' : 'reactivado'} en este dispositivo.`);
    } catch {
      setError('No se pudo actualizar el estado del integrante.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (member: TeamMember) => {
    if (busy || saving) return;
    setBusy(member.id); setError(''); setNotice('');
    try {
      const result = await removeTeamMember(member.id, members);
      setMembers(result.members);
      setSource(result.mode === 'supabase' ? 'supabase' : 'local');
      setNotice(result.mode === 'supabase'
        ? `${member.nombre} se quitó del equipo operativo.`
        : `${member.nombre} se quitó del equipo operativo en este dispositivo.`);
    } catch {
      setError('No se pudo quitar al integrante del equipo.');
    } finally {
      setBusy(null);
      setConfirmId(null);
      if (editingId === member.id) cancelEdit();
    }
  };

  return <>
    <Notice>{sourceNotice}</Notice>
    <Notice>
      Para que un integrante entre a la app, crea una cuenta con rol <Text type="smallBold">Cuadrilla</Text> en
      Usuarios y Roles. Usará la misma app del conductor: Mi recorrido, GPS, pesajes y registros.
    </Notice>
    {error ? <Notice error>{error}</Notice> : null}
    {notice ? <Notice success>{notice}</Notice> : null}

    <View style={styles.stats}>
      <Stat value={total} label="integrantes" icon="👷" />
      <Stat value={activeCount} label="activos" icon="✅" />
      <Stat value={titularCount} label="titulares" icon="🚛" />
      <Stat value={auxiliaryCount} label="auxiliares" icon="🧑‍🤝‍🧑" />
    </View>
    <Text type="small" themeColor="textSecondary">
      {vehicleCount} vehículo(s) registrado(s) en el equipo operativo.
    </Text>

    <SectionTitle action={<Badge tone="blue">{editingId ? 'Editando' : 'Nuevo'}</Badge>}>
      {editingId ? 'Editar integrante' : 'Registrar integrante'}
    </SectionTitle>
    <Card style={styles.form}>
      <View style={styles.fieldsRow}>
        <View style={styles.fieldWide}>
          <Field label="Nombres y apellidos" icon="👤" value={draft.nombre} maxLength={150}
            placeholder="Ej. YENSON GUTIERREZ ROMERO" autoCapitalize="words"
            onChangeText={(value) => setDraft((current) => ({ ...current, nombre: value }))} />
        </View>
        <View style={styles.fieldSmall}>
          <Field label="Celular" icon="📞" value={draft.celular} maxLength={30}
            placeholder="Ej. 967 758 396" keyboardType="phone-pad"
            onChangeText={(value) => setDraft((current) => ({ ...current, celular: value }))} />
        </View>
      </View>
      <Field label="Vehículo / unidad" icon="🚚" value={draft.vehiculo} maxLength={120}
        placeholder="Ej. CAMION HINNO EAF-022" autoCapitalize="characters"
        hint="Escribe la marca, modelo y placa tal como figura en la unidad."
        onChangeText={(value) => setDraft((current) => ({ ...current, vehiculo: value }))} />

      <View style={styles.roleBlock}>
        <Text type="small" themeColor="textSecondary">Rol en la cuadrilla</Text>
        <Chips values={TEAM_ROLES.map((role) => role.label)} value={teamRoleMeta(draft.rol).label}
          onChange={(label) => {
            const next = TEAM_ROLES.find((role) => role.label === label);
            if (next) setDraft((current) => ({ ...current, rol: next.id }));
          }} />
        <Text type="small" themeColor="textSecondary">{teamRoleMeta(draft.rol).detail}</Text>
      </View>

      <View style={styles.formActions}>
        <AppButton icon={editingId ? '💾' : '➕'} title={editingId ? 'Guardar cambios' : 'Agregar integrante'}
          loading={saving} onPress={() => void save()} />
        {editingId ? <AppButton variant="secondary" title="Cancelar edición" disabled={saving}
          onPress={cancelEdit} /> : null}
      </View>
    </Card>

    <SectionTitle action={<Badge tone="gray">{visible.length} de {total}</Badge>}>
      Personal operativo
    </SectionTitle>
    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por nombre, celular o vehículo" />
      </View>
      <Chips values={FILTERS} value={filter} onChange={setFilter} />
    </View>

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando equipo operativo" />
      : visible.length ? <View style={styles.grid}>
        {visible.map((member) => {
          const meta = teamRoleMeta(member.rol);
          const working = busy === member.id;
          return <Card key={member.id} style={[styles.member, !member.activo && styles.inactive]}>
            <View style={styles.memberHead}>
              <View style={styles.avatar}>
                <Text type="subtitle" style={{ color: UI.primaryDark }}>
                  {(member.nombre || 'E').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text type="smallBold" numberOfLines={2}>{member.nombre}</Text>
                <Text type="small" themeColor="textSecondary" numberOfLines={1}>
                  📞 {member.celular || 'Sin celular'}
                </Text>
                <Text type="small" themeColor="textSecondary" numberOfLines={2}>
                  🚚 {member.vehiculo || 'Sin vehículo'}
                </Text>
              </View>
              <Badge tone={meta.tone}>{meta.icon} {meta.label}</Badge>
            </View>

            <View style={styles.actions}>
              <Badge tone={member.activo ? 'green' : 'gray'} dot>
                {member.activo ? 'Activo' : 'Inactivo'}
              </Badge>
              <View style={styles.actionButtons}>
                <AppButton compact variant="secondary" title="Editar" disabled={working || saving}
                  onPress={() => startEdit(member)} />
                <AppButton compact variant="outline" title={member.activo ? 'Dar de baja' : 'Reactivar'}
                  disabled={working || saving} loading={working} onPress={() => void toggleActive(member)} />
                <AppButton compact variant="danger" title="Quitar" disabled={working || saving}
                  onPress={() => setConfirmId(member.id)} />
              </View>
            </View>

            {confirmId === member.id ? <View style={styles.confirm}>
              <Text type="small" style={{ flex: 1 }}>
                ¿Quitar a {member.nombre} del equipo operativo?
              </Text>
              <View style={styles.actionButtons}>
                <AppButton compact variant="danger" title="Sí, quitar" loading={working}
                  onPress={() => void remove(member)} />
                <AppButton compact variant="secondary" title="Cancelar"
                  onPress={() => setConfirmId(null)} />
              </View>
            </View> : null}
          </Card>;
        })}
      </View> : <EmptyState icon="👷" title="Sin integrantes en esta vista"
        description={members.length
          ? 'Ningún integrante coincide con el filtro o la búsqueda. Cambia el filtro para ver todo el equipo.'
          : 'Registra el primer titular o auxiliar con su celular y vehículo.'} />}

    <AppButton secondary title="Actualizar equipo operativo" disabled={loading} onPress={() => void reload()} />
  </>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  form: { gap: 14 },
  fieldsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldWide: { flexGrow: 1, flexBasis: 300, minWidth: 240 },
  fieldSmall: { flexGrow: 1, flexBasis: 180, minWidth: 170, maxWidth: 260 },
  roleBlock: { gap: 7 },
  formActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  tools: { gap: 10 },
  searchWrap: { minWidth: 260 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  member: { flexGrow: 1, flexBasis: 360, gap: 12 },
  inactive: { opacity: 0.68 },
  memberHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  actionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' },
  confirm: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: UI.dangerTint, borderRadius: 14, padding: 10 },
});

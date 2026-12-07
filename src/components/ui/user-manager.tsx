import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import {
  createManagedUser, deleteManagedUser, loadManagedUsers, MANAGED_ROLES, resetManagedUserPassword,
  roleMeta, setManagedUserActive, setManagedUserPermissions, setManagedUserRole,
  type ManagedRole, type ManagedUser,
} from '@/lib/admin-users';
import { formatBirthDate, formatPhone } from '@/lib/citizen-data';
import { PERMISSION_META, type Permission } from '@/lib/permissions';
import { LOCAL_ADMIN_ID, useSession } from '@/lib/session';

const FILTERS = ['Todos', 'Conductores', 'Cuadrillas', 'Supervisores', 'Administrativos', 'Ciudadanos', 'Suspendidos'];

const EMPTY_DRAFT = { nombre: '', email: '', password: '', rol: 'conductor' as ManagedRole };

/**
 * Gestión de cuentas del distrito desde el panel administrativo.
 *
 * Las cuentas creadas aquí existen en Supabase Auth con correo y contraseña
 * reales: sirven para entrar al panel (administrativo), a la app del conductor
 * o al portal ciudadano. Suspender una cuenta también bloquea su inicio de
 * sesión en Supabase, no solo la oculta del panel.
 */
export function UserManager({ currentUserId, onChanged }: { currentUserId?: string; onChanged?: () => void }) {
  const { signOut } = useSession();
  const demoSession = currentUserId === LOCAL_ADMIN_ID;
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [demoUsers, setDemoUsers] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [showPassword, setShowPassword] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const demoLock = 'Las cuentas de demostración no se pueden modificar. Inicia sesión con una cuenta administrativa de Supabase (correo, contraseña y código) para gestionar las cuentas reales.';
  const protectedLock = 'Esta cuenta es un administrador protegido: no se puede eliminar, suspender ni cambiar de rol.';
  /** Sin sesión real o con el listado de demostración, la sección es solo lectura. */
  const readOnly = demoSession || demoUsers;

  const reload = async (): Promise<void> => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await loadManagedUsers();
      setUsers(result.users);
      setDemoUsers(result.demo);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'No pudimos consultar las cuentas del distrito.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    void loadManagedUsers()
      .then((result) => {
        if (!active) return;
        setUsers(result.users);
        setDemoUsers(result.demo);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const total = users.length;
  const active = users.filter((user) => user.activo).length;
  const drivers = users.filter((user) => user.rol === 'conductor').length;
  const crews = users.filter((user) => user.rol === 'cuadrilla').length;
  const supervisors = users.filter((user) => user.rol === 'supervisor').length;
  const admins = users.filter((user) => user.rol === 'administrativo').length;

  const query = search.trim().toLowerCase();
  const visible = users.filter((user) => {
    if (filter === 'Conductores' && user.rol !== 'conductor') return false;
    if (filter === 'Cuadrillas' && user.rol !== 'cuadrilla') return false;
    if (filter === 'Supervisores' && user.rol !== 'supervisor') return false;
    if (filter === 'Administrativos' && user.rol !== 'administrativo') return false;
    if (filter === 'Ciudadanos' && user.rol !== 'ciudadano') return false;
    if (filter === 'Suspendidos' && user.activo) return false;
    if (!query) return true;
    return [user.nombre, user.email, roleMeta(user.rol).label, user.dni || '', user.telefono || '']
      .some((value) => value.toLowerCase().includes(query));
  });

  const create = async () => {
    if (busy) return;
    if (readOnly) { setError(demoLock); return; }
    setError(''); setNotice('');
    if (!draft.nombre.trim()) { setError('Escribe el nombre completo de la persona.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) { setError('Escribe un correo electrónico válido.'); return; }
    if (draft.password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setBusy('new');
    try {
      await createManagedUser(draft);
      setNotice(`Cuenta creada para ${draft.email.trim().toLowerCase()} con rol ${roleMeta(draft.rol).label.toLowerCase()}. Ya puede iniciar sesión con la contraseña indicada.`);
      setDraft(EMPTY_DRAFT);
      setShowPassword(false);
      await reload();
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo crear la cuenta.');
    } finally {
      setBusy(null);
    }
  };

  const changeRole = async (user: ManagedUser, role: ManagedRole) => {
    if (busy) return;
    if (user.protegido) { setError(protectedLock); return; }
    if (readOnly) { setError(demoLock); return; }
    setBusy(user.id); setError(''); setNotice('');
    try {
      await setManagedUserRole(user.id, role);
      setNotice(`${user.nombre} ahora tiene el rol ${roleMeta(role).label.toLowerCase()}.`);
      await reload();
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo cambiar el rol.');
    } finally {
      setBusy(null);
    }
  };

  const togglePermission = async (user: ManagedUser, permission: Permission) => {
    if (busy) return;
    if (user.protegido) { setError(protectedLock); return; }
    if (readOnly) { setError(demoLock); return; }
    if (user.rol === 'administrativo') { setError('El administrador siempre tiene acceso total.'); return; }
    const current: Permission[] = user.permisos;
    const next: Permission[] = current.includes(permission)
      ? current.filter((item) => item !== permission)
      : [...current, permission];
    setBusy(user.id); setError(''); setNotice('');
    try {
      await setManagedUserPermissions(user.id, next);
      setUsers((list) => list.map((item) => item.id === user.id ? { ...item, permisos: next } : item));
      setNotice(`Permisos de ${user.nombre} actualizados.`);
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudieron actualizar los permisos.');
    } finally {
      setBusy(null);
    }
  };

  const toggleStatus = async (user: ManagedUser) => {
    if (busy) return;
    if (user.protegido) { setError(protectedLock); return; }
    if (readOnly) { setError(demoLock); return; }
    setBusy(user.id); setError(''); setNotice('');
    try {
      await setManagedUserActive(user.id, !user.activo);
      setNotice(user.activo
        ? `${user.nombre} quedó suspendido y ya no puede iniciar sesión.`
        : `${user.nombre} quedó reactivado y puede volver a iniciar sesión.`);
      await reload();
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo actualizar el estado de la cuenta.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (user: ManagedUser) => {
    if (busy) return;
    if (user.protegido) { setError(protectedLock); return; }
    if (readOnly) { setError(demoLock); return; }
    setBusy(user.id); setError(''); setNotice('');
    try {
      await deleteManagedUser(user.id);
      setNotice(`La cuenta de ${user.nombre} se eliminó.`);
      setConfirmDelete(null);
      await reload();
      onChanged?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo eliminar la cuenta.');
      setConfirmDelete(null);
    } finally {
      setBusy(null);
    }
  };

  const changePassword = async (user: ManagedUser) => {
    if (busy) return;
    if (user.protegido) { setError(protectedLock); return; }
    if (readOnly) { setError(demoLock); return; }
    setBusy(user.id); setError(''); setNotice('');
    try {
      await resetManagedUserPassword(user.id, newPassword);
      setNotice(`Contraseña actualizada para ${user.nombre}. Entrégasela en persona.`);
      setPasswordFor(null);
      setNewPassword('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se pudo restablecer la contraseña.');
    } finally {
      setBusy(null);
    }
  };

  return <>
    <Notice>
      Las cuentas creadas aquí se guardan en Supabase Auth con correo y contraseña reales: el
      administrativo entra al panel, el conductor a la app de campo y el ciudadano al portal. Al
      suspender una cuenta también se bloquea su inicio de sesión.
    </Notice>
    {loadError ? <Notice error>{loadError}</Notice> : null}
    {demoSession ? <Card style={styles.demoCard}>
      <Text type="smallBold">Sesión de demostración local</Text>
      <Text type="small" themeColor="textSecondary">
        No hay una sesión de Supabase activa, así que esta sección no puede leer las cuentas reales
        del distrito. Ingresa con tu cuenta administrativa (correo, contraseña y el código enviado a
        tu correo) para verlas y gestionarlas.
      </Text>
      <AppButton compact variant="secondary" icon="🔐" title="Iniciar sesión con mi cuenta"
        onPress={() => void signOut()} />
    </Card> : null}
    {demoUsers && !demoSession ? <Notice>
      No pudimos leer las cuentas reales de Supabase desde esta sesión. Mostramos las cuentas de
      demostración que ya tienen un rol asignado para que la lista no quede vacía. Inicia sesión con
      tu cuenta administrativa real y pulsa «Actualizar cuentas» para ver el padrón completo.
    </Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}
    {notice ? <Notice success>{notice}</Notice> : null}

    <View style={styles.stats}>
      <Stat value={total} label="cuentas" icon="👥" />
      <Stat value={active} label="activas" icon="✅" />
      <Stat value={admins} label="administrativos" icon="🏛️" />
      <Stat value={supervisors} label="supervisores" icon="📋" />
      <Stat value={drivers} label="conductores" icon="🚛" />
      <Stat value={crews} label="cuadrillas" icon="👷" />
    </View>

    <SectionTitle action={<Badge tone="blue">Credenciales reales</Badge>}>Crear cuenta</SectionTitle>
    <Card style={styles.form}>
      <View style={styles.fieldsRow}>
        <View style={styles.fieldWide}>
          <Field label="Nombre completo" icon="👤" value={draft.nombre} maxLength={150}
            placeholder="Ej. María Salazar" autoCapitalize="words"
            onChangeText={(value) => setDraft((current) => ({ ...current, nombre: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Correo electrónico" icon="✉️" value={draft.email} maxLength={200}
            placeholder="persona@ecopillco.com" autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address"
            onChangeText={(value) => setDraft((current) => ({ ...current, email: value }))} />
        </View>
        <View style={styles.fieldWide}>
          <Field label="Contraseña inicial" icon="🔒" value={draft.password} maxLength={72}
            placeholder="Mínimo 8 caracteres" secureTextEntry={!showPassword}
            autoCapitalize="none" autoCorrect={false}
            hint="Se entrega en persona; la persona podrá cambiarla luego."
            onChangeText={(value) => setDraft((current) => ({ ...current, password: value }))}
            right={<Text accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onPress={() => setShowPassword((current) => !current)} style={styles.eye}>{showPassword ? '🙈' : '👁️'}</Text>} />
        </View>
      </View>

      <View style={styles.roleBlock}>
        <Text type="small" themeColor="textSecondary">Rol y acceso</Text>
        <Chips values={MANAGED_ROLES.map((role) => role.label)} value={roleMeta(draft.rol).label}
          onChange={(label) => {
            const next = MANAGED_ROLES.find((role) => role.label === label);
            if (next) setDraft((current) => ({ ...current, rol: next.id }));
          }} />
        <Text type="small" themeColor="textSecondary">{roleMeta(draft.rol).detail}</Text>
      </View>

      <AppButton icon="➕" title="Crear cuenta con acceso" loading={busy === 'new'} disabled={readOnly} onPress={() => void create()} />
      <Text type="small" themeColor="textSecondary">
        El correo queda confirmado automáticamente: las credenciales funcionan de inmediato.
        El primer acceso de conductores y administrativos pide además el código de 6 dígitos
        que Supabase envía a ese correo, así que debe ser un buzón real.
      </Text>
    </Card>

    <SectionTitle action={<Badge tone="gray">{visible.length} de {total}</Badge>}>Cuentas del distrito</SectionTitle>
    <View style={styles.tools}>
      <View style={styles.searchWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por nombre, correo o rol" />
      </View>
      <Chips values={FILTERS} value={filter} onChange={setFilter} />
    </View>

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando cuentas" />
      : visible.length ? visible.map((user) => {
        const meta = roleMeta(user.rol);
        const isSelf = user.id === currentUserId;
        const protegido = user.protegido;
        const location = [user.departamento, user.provincia, user.distrito].filter(Boolean).join(' / ');
        const hasCitizenData = Boolean(user.dni || user.fechaNacimiento || user.telefono || location);
        return <Card key={user.id} style={styles.userCard}>
          <View style={styles.head}>
            <View style={styles.avatar}>
              <Text type="subtitle" style={{ color: UI.primaryDark }}>{(user.nombre || 'U').charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <Text type="smallBold" numberOfLines={1}>{user.nombre}</Text>
              <Text type="small" themeColor="textSecondary" numberOfLines={1}>{user.email || 'Sin correo registrado'}</Text>
              <View style={styles.badges}>
                <Badge tone="blue">{meta.icon} {meta.label}</Badge>
                <Badge tone={user.activo ? 'green' : 'red'} dot>{user.activo ? 'Activa' : 'Suspendida'}</Badge>
                {protegido ? <Badge tone="amber">🔒 Protegido</Badge> : null}
                {isSelf ? <Badge tone="amber">Tu cuenta</Badge> : null}
              </View>
            </View>
          </View>

          {hasCitizenData ? <View style={styles.personal}>
            <Text type="small" themeColor="textSecondary">Datos personales del ciudadano</Text>
            <View style={styles.personalRow}>
              {user.dni ? <Badge tone="gray">🪪 DNI {user.dni}</Badge> : null}
              {user.fechaNacimiento ? <Badge tone="gray">🎂 {formatBirthDate(user.fechaNacimiento)}</Badge> : null}
              {user.telefono ? <Badge tone="gray">📱 {formatPhone(user.telefono)}</Badge> : null}
            </View>
            {location ? <Text type="small" themeColor="textSecondary">🏠 {location}</Text> : null}
          </View> : null}

          {protegido ? <Notice>
            🔒 Esta cuenta está protegida: no se puede eliminar, suspender ni cambiar de rol.
          </Notice> : null}

          <View style={styles.roleBlock}>
            <Text type="small" themeColor="textSecondary">Rol asignado</Text>
            <View pointerEvents={protegido ? 'none' : 'auto'} style={protegido ? { opacity: 0.65 } : undefined}>
              <Chips values={MANAGED_ROLES.map((role) => role.label)} value={meta.label}
                onChange={(label) => {
                  const next = MANAGED_ROLES.find((role) => role.label === label);
                  if (next && next.id !== user.rol) void changeRole(user, next.id);
                }} />
            </View>
            <Text type="small" themeColor="textSecondary">{meta.detail}</Text>
          </View>

          {user.rol === 'supervisor' || user.rol === 'administrativo' ? <View style={styles.permissionBlock}>
            <View style={styles.permissionHead}>
              <Text type="smallBold">Permisos del panel</Text>
              <Badge tone={user.rol === 'administrativo' ? 'green' : 'blue'}>
                {user.rol === 'administrativo' ? 'Acceso total' : `${user.permisos.length} permiso(s)`}
              </Badge>
            </View>
            <View style={styles.permissionGrid}>
              {PERMISSION_META.map((permission) => {
                const active = user.rol === 'administrativo' || user.permisos.includes(permission.id);
                return <Pressable key={permission.id}
                  accessibilityRole="checkbox" accessibilityState={{ checked: active }}
                  aria-checked={active} disabled={busy === user.id || user.rol === 'administrativo' || readOnly || protegido}
                  onPress={() => void togglePermission(user, permission.id)}
                  style={({ pressed }) => [
                    styles.permissionPill,
                    active && styles.permissionPillOn,
                    (busy === user.id || user.rol === 'administrativo' || readOnly || protegido) && { opacity: 0.65 },
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Text type="small" style={[styles.permissionText, active && styles.permissionTextOn]}>
                    {active ? '✓ ' : ''}{permission.label}
                  </Text>
                </Pressable>;
              })}
            </View>
            <Text type="small" themeColor="textSecondary">
              {user.rol === 'administrativo'
                ? 'El administrador conserva todos los permisos.'
                : 'Activa solo los módulos que este supervisor puede usar. Los cambios se aplican en su próximo inicio de sesión.'}
            </Text>
          </View> : null}

          <View style={styles.actions}>
            <AppButton compact variant="secondary" icon="🔑" title="Restablecer contraseña"
              disabled={busy === user.id || readOnly || protegido}
              onPress={() => { setPasswordFor(passwordFor === user.id ? null : user.id); setNewPassword(''); }} />
            <AppButton compact variant={user.activo ? 'secondary' : 'primary'}
              icon={user.activo ? '⏸' : '▶'} title={user.activo ? 'Suspender' : 'Reactivar'}
              disabled={isSelf || busy === user.id || readOnly || protegido} loading={busy === user.id}
              onPress={() => void toggleStatus(user)} />
            <AppButton compact variant="danger" icon="🗑" title="Eliminar"
              disabled={isSelf || busy === user.id || readOnly || protegido}
              onPress={() => setConfirmDelete(user.id)} />
          </View>

          {confirmDelete === user.id ? <View style={styles.inline}>
            <Text type="small">
              ¿Eliminar definitivamente la cuenta de {user.nombre}? Esta acción no se puede deshacer.
            </Text>
            <View style={styles.inlineActions}>
              <AppButton compact variant="danger" title="Sí, eliminar" loading={busy === user.id} onPress={() => void remove(user)} />
              <AppButton compact variant="secondary" title="Cancelar" onPress={() => setConfirmDelete(null)} />
            </View>
          </View> : null}

          {passwordFor === user.id ? <View style={styles.inline}>
            <Field label={`Nueva contraseña para ${user.nombre}`} icon="🔑" value={newPassword}
              maxLength={72} secureTextEntry autoCapitalize="none" autoCorrect={false}
              placeholder="Mínimo 8 caracteres" hint="La anterior dejará de funcionar de inmediato."
              onChangeText={setNewPassword} />
            <View style={styles.inlineActions}>
              <AppButton compact title="Guardar contraseña" loading={busy === user.id}
                disabled={newPassword.length < 8} onPress={() => void changePassword(user)} />
              <AppButton compact variant="secondary" title="Cancelar"
                onPress={() => { setPasswordFor(null); setNewPassword(''); }} />
            </View>
          </View> : null}
        </Card>;
      }) : <EmptyState title="Sin cuentas que mostrar" icon="👥"
        description="Crea la primera cuenta arriba o cambia el filtro de búsqueda." />}

    <AppButton secondary title="Actualizar cuentas" disabled={loading} onPress={() => void reload()} />
  </>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  form: { gap: 14 },
  fieldsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldWide: { flexGrow: 1, flexBasis: 260, minWidth: 220 },
  eye: { fontSize: 17, lineHeight: 22, paddingHorizontal: 4 },

  tools: { gap: 10 },
  searchWrap: { minWidth: 240 },
  demoCard: { gap: 10 },
  roleBlock: { gap: 7 },
  permissionBlock: { gap: 9, backgroundColor: UI.tint, borderWidth: 1, borderColor: UI.tintStrong, borderRadius: 14, padding: 12 },
  permissionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  permissionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  permissionPill: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  permissionPillOn: { backgroundColor: UI.primary, borderColor: UI.primary },
  permissionText: { color: UI.muted, fontSize: 11.5, lineHeight: 16, fontWeight: '700' },
  permissionTextOn: { color: '#FFFFFF' },

  userCard: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  personal: { gap: 7, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 12 },
  personalRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inline: { gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 12 },
  inlineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { CitizenBalanceCard } from '@/components/citizen-balance-card';
import { AppButton, AppScreen, Badge, Card, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { DeleteAccountCard } from '@/components/ui/delete-account-card';
import { DELETE_ACCOUNT_PATH } from '@/constants/contact';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { formatAccountDate, loadAccountData, type AccountData } from '@/lib/account-profile';
import { formatBirthDate, formatPhone } from '@/lib/citizen-data';
import { useSession, type Role } from '@/lib/session';
import { formatKg, formatRecordDate } from '@/lib/waste-typing';

const ROLE_LABEL: Record<Role, string> = {
  ciudadano: 'Ciudadano',
  conductor: 'Conductor',
  supervisor: 'Supervisor',
  administrativo: 'Administrativo',
};

const REPORT_STATUS: Record<string, string> = {
  pendiente: 'Pendiente',
  validado: 'Validado',
  en_atencion: 'En atención',
  atendido: 'Atendido',
};

/**
 * Perfil completo del usuario. Muestra los datos de la cuenta para todos los
 * roles y, según el rol, el domicilio, el saldo ecológico y los reportes del
 * ciudadano o la ruta y la actividad del conductor.
 */
export default function AccountScreen() {
  const { profile, signOut } = useSession();
  const load = useCallback(
    () => (profile ? loadAccountData(profile) : Promise.resolve(null)),
    [profile],
  );
  const { data, loading, error: loadError, refresh: refreshAccount } = useRemoteData<AccountData | null>(load, null);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const details = data?.details;
  const role = details?.rol ?? profile?.role ?? 'ciudadano';
  const name = details?.nombre || profile?.name?.trim() || 'Usuario';
  const email = details?.email || profile?.email || '';
  const active = details?.activo !== false;
  const initial = name.charAt(0).toUpperCase();
  const reports = data?.reports ?? [];
  const route = data?.route;
  const home = data?.home;
  const homeInfo = data?.homeInfo;
  const field = data?.fieldSummary;
  const weighing = data?.weighingSummary;
  const waste = data?.wasteSummary;

  const handleSignOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await signOut();
    } catch {
      setError('No se pudo cerrar la sesión. Inténtalo otra vez.');
    } finally {
      setSigningOut(false);
    }
  };

  return <AppScreen title="Mi perfil" subtitle="Tus datos, tu actividad y tu seguridad">
    <Card style={styles.profile}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="subtitle" numberOfLines={2}>{name}</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>
          {email || 'Sin correo registrado'}
        </Text>
      </View>
      <View style={styles.badges}>
        <Badge tone="blue">{ROLE_LABEL[role]}</Badge>
        <Badge tone={active ? 'green' : 'red'} dot>{active ? 'Activa' : 'Suspendida'}</Badge>
      </View>
    </Card>

    {!active ? <Notice error>
      Esta cuenta está suspendida. Escríbenos desde el Centro de ayuda para revisarlo.
    </Notice> : null}
    {loadError ? <Notice>No pudimos leer todos tus datos desde el servidor. Mostramos la información disponible en tu sesión.</Notice> : null}

    <SectionTitle>Datos de la cuenta</SectionTitle>
    <Card style={styles.section}>
      <DataRow icon="👤" label="Nombre completo" value={name} />
      <DataRow icon="✉️" label="Correo electrónico" value={email || 'No registrado'} selectable />
      <DataRow icon="🪪" label="Rol" value={ROLE_LABEL[role]} />
      <DataRow icon="🟢" label="Estado" value={active ? 'Cuenta activa' : 'Cuenta suspendida'} />
      <DataRow icon="📅" label="Miembro desde" value={formatAccountDate(details?.createdAt)} />
      <DataRow icon="🕒" label="Último acceso" value={details?.lastSignInAt ? formatRecordDate(details.lastSignInAt) : 'No disponible'} />
      <DataRow icon="🪪" label="DNI" value={details?.dni || 'No registrado'} selectable />
      <DataRow icon="🎂" label="Fecha de nacimiento" value={formatBirthDate(details?.fechaNacimiento) || 'No registrada'} />
      <DataRow icon="📱" label="Teléfono" value={formatPhone(details?.telefono) || 'No registrado'} />
      <DataRow icon="🌎" label="Departamento" value={details?.departamento || 'No registrado'} />
      <DataRow icon="🏙️" label="Provincia" value={details?.provincia || 'No registrada'} />
      <DataRow icon="📍" label="Distrito" value={details?.distrito || 'No registrado'} />
      {role === 'ciudadano'
        ? <DataRow icon="♻️" label="Código de segregación" value={details?.codigoSegregacion || 'Sin vincular'} selectable />
        : null}
      <DataRow icon="🔐" label="Verificación en dos pasos" value="Activada · código al correo" />
      <DataRow icon="🆔" label="ID de usuario" value={details?.id || profile?.id || 'No disponible'} selectable />
      {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando datos de la cuenta" /> : null}
    </Card>

    {role === 'ciudadano' ? <>
      <SectionTitle action={<Badge tone={home ? 'green' : 'amber'} dot>{home ? 'Definido' : 'Pendiente'}</Badge>}>
        Mi domicilio
      </SectionTitle>
      <Card style={styles.section}>
        {home && homeInfo ? <>
          <DataRow icon="🏠" label="Referencia" value={home.label} />
          <DataRow icon="🧭" label="Coordenadas" value={`${home.latitude.toFixed(5)}, ${home.longitude.toFixed(5)}`} selectable />
          <DataRow icon="🚛" label="Ruta que te atiende" value={`${homeInfo.name} · ${homeInfo.sector}`} />
          <DataRow icon="🕒" label="Horario" value={`${homeInfo.schedule} · ${homeInfo.days}`} />
          {home.savedAt ? <DataRow icon="📅" label="Actualizado" value={formatRecordDate(home.savedAt)} /> : null}
          <AppButton variant="secondary" icon="✏️" title="Cambiar mi ubicación" onPress={() => router.push('/citizen-map')} />
        </> : <>
          <Text type="small" themeColor="textSecondary">
            Aún no has registrado tu casa o punto de recolección.
          </Text>
          <AppButton icon="📍" title="Definir mi ubicación" onPress={() => router.push('/citizen-map')} />
        </>}
      </Card>

      <SectionTitle>Mi saldo ecológico</SectionTitle>
      <CitizenBalanceCard userId={profile?.id} onLinked={refreshAccount} />

      <SectionTitle action={<Badge tone="gray" dot>{reports.length}</Badge>}>Mis reportes</SectionTitle>
      <Card style={styles.section}>
        {reports.length ? <>
          <Text type="smallBold">
            {reports.length === 1 ? 'Has enviado 1 reporte' : `Has enviado ${reports.length} reportes`}
          </Text>
          {reports.slice(0, 3).map((report) => <View key={report.id} style={styles.reportBox}>
            <Badge tone="amber">{REPORT_STATUS[report.estado || 'pendiente'] || 'Pendiente'}</Badge>
            <Text type="small" numberOfLines={2}>{report.descripcion}</Text>
            <Text type="small" themeColor="textSecondary">
              {report.created_at ? formatRecordDate(report.created_at) : 'Sin fecha'}
            </Text>
          </View>)}
          {reports.length > 3 ? <Text type="small" themeColor="textSecondary">
            Y {reports.length - 3} reporte(s) más en tu historial.
          </Text> : null}
        </> : <Text type="small" themeColor="textSecondary">
          Todavía no has enviado reportes de puntos críticos.
        </Text>}
        <AppButton variant="secondary" icon="📍" title="Reportar un punto crítico" onPress={() => router.push('/alert-residuos')} />
      </Card>
    </> : null}

    {role === 'conductor' ? <>
      <SectionTitle>Mi ruta asignada</SectionTitle>
      <Card style={styles.section}>
        {route ? <>
          <View style={styles.routeHead}>
            <View style={[styles.routeIcon, { backgroundColor: `${route.color}18` }]}>
              <Text style={styles.routeEmoji}>🚛</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text type="subtitle">{route.name}</Text>
              <Text type="small" themeColor="textSecondary">{route.sector}</Text>
            </View>
          </View>
          <DataRow icon="🚚" label="Vehículo" value={route.truck} />
          <DataRow icon="🕒" label="Horario" value={route.schedule} />
          <DataRow icon="🗓️" label="Días" value={route.days} />
          <DataRow icon="🛣️" label="Calles" value={route.streets} />
          <AppButton variant="secondary" icon="🗺️" title="Ver mapa de mi ruta" onPress={() => router.push('/collector-map')} />
        </> : <Text type="small" themeColor="textSecondary">No hay una ruta asignada todavía.</Text>}
      </Card>

      <SectionTitle>Mi actividad</SectionTitle>
      <View style={styles.grid}>
        <Stat icon="📝" value={field?.count ?? '—'} label="Registros de campo" />
        <Stat icon="⚖️" value={field ? `${formatKg(field.totalKg)} kg` : '—'} label="Pesados en campo" />
      </View>
      <View style={styles.grid}>
        <Stat icon="⚠️" value={field?.incidents ?? '—'} label="Incidencias" />
        <Stat icon="♻️" value={waste?.stops ?? '—'} label="Paradas tipificadas" />
      </View>
      <View style={styles.grid}>
        <Stat icon="🏋️" value={weighing ? `${formatKg(weighing.totalKg)} kg` : '—'} label="Pesajes de balanza" />
        <Stat icon="📦" value={weighing?.count ?? '—'} label="Pesajes registrados" />
      </View>
      <Text type="small" themeColor="textSecondary" style={styles.help}>
        Los resúmenes se actualizan con los registros sincronizados en Supabase.
      </Text>
    </> : null}

    <SectionTitle>Seguridad y privacidad</SectionTitle>
    <Card style={styles.section}>
      <DataRow icon="🔐" label="Verificación en dos pasos" value="Activada · cada inicio de sesión pide un código enviado a tu correo" />
      <AppButton variant="outline" icon="🛡️" title="Política de privacidad" onPress={() => router.push('/privacy')} />
      <AppButton variant="outline" icon="🏛️" title="Fuentes oficiales del distrito" onPress={() => router.push('/official-sources')} />
      <AppButton variant="outline" icon="📄" title="Cómo eliminar mi cuenta" onPress={() => router.push(DELETE_ACCOUNT_PATH)} />
      {error ? <Notice error>{error}</Notice> : null}
      <AppButton variant="outline" icon="🚪" title="Cerrar sesión" loading={signingOut} onPress={() => void handleSignOut()} />
    </Card>

    <DeleteAccountCard />

    <Text type="small" style={styles.footer}>
      Si tus datos no son correctos, escríbenos desde el Centro de ayuda.
    </Text>
  </AppScreen>;
}

function DataRow({ icon, label, value, selectable }: {
  icon: string; label: string; value: string; selectable?: boolean;
}) {
  return <View style={styles.dataRow}>
    <Text style={styles.dataIcon}>{icon}</Text>
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <Text type="small" themeColor="textSecondary">{label}</Text>
      <Text type="smallBold" selectable={selectable} numberOfLines={4}>{value}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800' },
  badges: { alignItems: 'flex-end', gap: 6 },
  section: { gap: 12 },
  dataRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dataIcon: { fontSize: 15, lineHeight: 21, width: 22, textAlign: 'center' },
  reportBox: { gap: 6, backgroundColor: UI.input, borderRadius: 12, borderWidth: 1, borderColor: UI.border, padding: 11 },
  routeHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  routeIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  routeEmoji: { fontSize: 23, lineHeight: 29 },
  grid: { flexDirection: 'row', gap: 10 },
  help: { textAlign: 'center' },
  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, lineHeight: 15, letterSpacing: 0.3, marginTop: 2 },
});

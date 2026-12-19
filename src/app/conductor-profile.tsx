import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { ConductorMenu } from '@/components/ui/conductor-menu';
import { DeleteAccountCard } from '@/components/ui/delete-account-card';
import { routeStatus } from '@/lib/models';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { DEMO_ROUTES } from '@/lib/georeferencing';
import { useSimulation, useSimulationControls } from '@/lib/simulation';
import { useSession } from '@/lib/session';
import { fetchFieldRecords, formatKg, summarizeFieldRecords } from '@/lib/field-records';

/**
 * Perfil del conductor: sus datos de cuenta, la ruta que tiene asignada,
 * un resumen de su actividad en campo y sus opciones de seguridad.
 */
export default function ConductorProfileScreen() {
  const { profile, signOut } = useSession();
  const { assignedRouteId } = useSimulationControls();
  const loadFieldRecords = useCallback(() => fetchFieldRecords(profile?.id), [profile?.id]);
  const { data: records, error } = useRemoteData(loadFieldRecords, []);
  const [busy, setBusy] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  const route = DEMO_ROUTES.find((r) => r.id === assignedRouteId)!;
  const summary = summarizeFieldRecords(records);
  const name = profile?.name?.trim() || 'Conductor';
  const initial = name.charAt(0).toUpperCase();

  const handleSignOut = async () => {
    setBusy(true);
    setSignOutError('');
    try {
      await signOut();
    } catch {
      setSignOutError('No se pudo cerrar la sesión. Inténtalo otra vez.');
      setBusy(false);
    }
  };

  return <AppScreen title="Mi perfil" subtitle="EcoPillco · Conductor" action={<ConductorMenu active="Mi perfil" />}>
    <Card style={styles.identity}>
      <View style={styles.identityRow}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="title" style={styles.name} numberOfLines={2}>{name}</Text>
          <Text type="small" themeColor="textSecondary">Conductor · Cuadrilla A</Text>
        </View>
      </View>
      <View style={styles.identityRows}>
        {profile?.email ? <View style={styles.dataRow}>
          <Text style={styles.dataIcon}>✉️</Text>
          <Text type="small" themeColor="textSecondary" style={styles.dataText} numberOfLines={1}>{profile.email}</Text>
        </View> : null}
        <View style={styles.dataRow}>
          <Text style={styles.dataIcon}>🛡️</Text>
          <Text type="small" themeColor="textSecondary" style={styles.dataText}>
            Acceso con correo y contraseña
          </Text>
        </View>
      </View>
      <Badge tone="green" dot>Cuenta activa</Badge>
    </Card>

    <SectionTitle action={<AssignedRouteStatusBadge />}>
      Mi ruta asignada
    </SectionTitle>
    <Card style={styles.routeCard}>
      <View style={styles.routeHead}>
        <View style={[styles.routeIcon, { backgroundColor: `${route.color}18` }]}>
          <Text style={styles.routeEmoji}>🚛</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="subtitle">{route.name}</Text>
          <Text type="small" themeColor="textSecondary">{route.sector}</Text>
        </View>
      </View>
      <View style={styles.pills}>
        <View style={styles.pill}><Text style={styles.pillIcon}>🕒</Text><Text style={styles.pillText}>{route.schedule}</Text></View>
        <View style={styles.pill}><Text style={styles.pillIcon}>🚚</Text><Text style={styles.pillText}>{route.truck}</Text></View>
      </View>
      <Text type="small" themeColor="textSecondary">{route.days}</Text>
      <Text type="small" themeColor="textSecondary">{route.streets}</Text>
      <AppButton variant="secondary" icon="🗺️" title="Ver mapa de mi ruta" onPress={() => router.push('/collector-map')} />
    </Card>

    <SectionTitle>Resumen operativo</SectionTitle>
    <View style={styles.grid}>
      <Stat icon="📝" value={summary.count} label="Registros de campo" />
      <Stat icon="⚖️" value={`${formatKg(summary.totalKg)} kg`} label="Residuos pesados" />
    </View>
    <View style={styles.grid}>
      <Stat icon="⚠️" value={summary.incidents} label="Incidencias reportadas" />
      <Stat icon="👷" value="A" label="Cuadrilla asignada" />
    </View>
    {error ? <Notice>No pudimos cargar tus registros desde la nube. El resumen muestra solo lo disponible en este dispositivo.</Notice> : null}

    <SectionTitle>Seguridad y privacidad</SectionTitle>
    <Card style={styles.security}>
      <View style={styles.securityRow}>
        <View style={styles.securityIcon}><Text style={styles.securityEmoji}>🔐</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="smallBold">Inicio de sesión</Text>
          <Text type="small" themeColor="textSecondary">
            Entras directamente con tu correo y contraseña.
          </Text>
        </View>
      </View>
      <AppButton variant="outline" icon="🛡️" title="Política de privacidad" onPress={() => router.push('/privacy')} />
      <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Cerrando sesión' : 'Cerrar sesión'}
        disabled={busy} onPress={() => void handleSignOut()}
        style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
        {busy
          ? <ActivityIndicator color={UI.danger} />
          : <><Text style={styles.signOutIcon}>🚪</Text><Text style={styles.signOutLabel}>Cerrar sesión</Text></>}
      </Pressable>
      {signOutError ? <Text type="small" style={styles.error}>{signOutError}</Text> : null}
    </Card>

    <SectionTitle>Mi cuenta</SectionTitle>
    <DeleteAccountCard />

    <Text type="small" themeColor="textSecondary" style={styles.footnote}>
      Si tus datos no son correctos, escríbenos desde el Centro de ayuda para actualizar tu cuenta.
    </Text>
  </AppScreen>;
}

function AssignedRouteStatusBadge() {
  const { fleet, assignedRouteId } = useSimulation();
  const vehicle = fleet.find((v) => v.routeId === assignedRouteId);
  const status = vehicle?.status ?? 'pendiente';
  return <Badge tone={status === 'en_curso' ? 'green' : 'gray'} dot>{routeStatus(status)}</Badge>;
}

const styles = StyleSheet.create({
  identity: { gap: 12 },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: { width: 62, height: 62, borderRadius: 31, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 26, lineHeight: 33, fontWeight: '800' },
  name: { fontSize: 24, lineHeight: 30 },
  identityRows: { gap: 7 },
  dataRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dataIcon: { fontSize: 14, lineHeight: 20 },
  dataText: { flex: 1, minWidth: 0 },

  routeCard: { gap: 10 },
  routeHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  routeIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  routeEmoji: { fontSize: 23, lineHeight: 29 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  pillIcon: { fontSize: 12, lineHeight: 17 },
  pillText: { color: UI.ink, fontSize: 11.5, lineHeight: 16, fontWeight: '700' },

  grid: { flexDirection: 'row', gap: 10 },

  security: { gap: 12 },
  securityRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  securityIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  securityEmoji: { fontSize: 20, lineHeight: 26 },

  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(220,38,38,0.35)', backgroundColor: 'rgba(220,38,38,0.08)', paddingVertical: 13, minHeight: 48 },
  signOutIcon: { fontSize: 16, lineHeight: 22 },
  signOutLabel: { color: UI.danger, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  error: { color: UI.danger, textAlign: 'center' },
  footnote: { textAlign: 'center', lineHeight: 19 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Notice } from '@/components/ui/app-ui';
import { DeleteAccountCard } from '@/components/ui/delete-account-card';
import { DELETE_ACCOUNT_PATH } from '@/constants/contact';
import { UI } from '@/constants/theme';
import { useSession, type Role } from '@/lib/session';

const ROLE_LABEL: Record<Role, string> = {
  ciudadano: 'Ciudadano',
  conductor: 'Conductor',
  administrativo: 'Administrativo',
};

/**
 * Perfil del ciudadano: sus datos, privacidad y la eliminación de la cuenta.
 * Se abre desde la tarjeta del perfil en el menú ☰.
 */
export default function AccountScreen() {
  const { profile, signOut } = useSession();
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const name = profile?.name?.trim() || 'Vecino';
  const initial = name.charAt(0).toUpperCase();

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

  return <AppScreen title="Mi perfil" subtitle="Tus datos, tu privacidad y tu acceso">
    <Card style={styles.profile}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="subtitle" numberOfLines={1}>{name}</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>{profile?.email || 'Sin correo registrado'}</Text>
      </View>
      <Badge tone="blue">{ROLE_LABEL[profile?.role ?? 'ciudadano']}</Badge>
    </Card>

    <Card style={styles.section}>
      <Text type="subtitle">Privacidad</Text>
      <AppButton variant="outline" icon="🛡️" title="Política de privacidad" onPress={() => router.push('/privacy')} />
      <AppButton variant="outline" icon="📄" title="Cómo eliminar mi cuenta" onPress={() => router.push(DELETE_ACCOUNT_PATH)} />
    </Card>

    <DeleteAccountCard />

    <Card style={styles.section}>
      <Text type="subtitle">Sesión</Text>
      {error ? <Notice error>{error}</Notice> : null}
      <AppButton variant="outline" icon="🚪" title="Cerrar sesión" loading={signingOut} onPress={handleSignOut} />
    </Card>

    <Text type="small" style={styles.footer}>EcoPillco · Municipalidad Distrital de Pillcomarca</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 19, lineHeight: 25, fontWeight: '800' },
  section: { gap: 10 },
  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, letterSpacing: 0.4, marginTop: 2 },
});

import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Card, Notice } from '@/components/ui/app-ui';
import { PRIVACY_EMAIL, deletionMailto } from '@/constants/contact';
import { deleteMyAccount } from '@/lib/account';
import { useSession } from '@/lib/session';

/**
 * Tarjeta "Eliminar mi cuenta" reutilizable.
 *
 * Se muestra en "Mi perfil" del ciudadano y en el perfil del conductor, porque
 * Google Play exige una ruta clara dentro de la app para eliminar la cuenta.
 * La baja real ocurre en la función SQL `ecopillco_delete_my_account`, ya que
 * el cliente no puede borrar su propio registro en auth.users.
 */
export function DeleteAccountCard() {
  const { resetSession } = useSession();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await deleteMyAccount();
      // La cuenta ya no existe: no se puede cerrar sesión contra el servidor.
      await resetSession();
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `No pudimos eliminar tu cuenta. Escríbenos a ${PRIVACY_EMAIL}.`);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return <Card style={styles.section}>
    <Text type="subtitle">Eliminar mi cuenta</Text>
    <Text type="small" themeColor="textSecondary">
      Se borran tu perfil y tus datos de acceso. Tus reportes y los registros del distrito se
      conservan sin asociarse a tu nombre. Esta acción no se puede deshacer.
    </Text>
    {error ? <Notice error>{error}</Notice> : null}
    {confirming ? <>
      <Notice error>
        ¿Seguro que quieres eliminar tu cuenta? Perderás el acceso a EcoPillco de inmediato.
      </Notice>
      <AppButton variant="danger" icon="🗑️" title="Sí, eliminar mi cuenta" loading={busy} onPress={handleDelete} />
      <AppButton variant="outline" title="Cancelar" disabled={busy} onPress={() => setConfirming(false)} />
    </> : <AppButton variant="danger" icon="🗑️" title="Eliminar mi cuenta"
      onPress={() => { setError(''); setConfirming(true); }} />}
    <Text type="small" themeColor="textSecondary">
      Si prefieres hacerlo por correo, escríbenos a {PRIVACY_EMAIL}.
    </Text>
    <AppButton variant="outline" icon="✉️" title={`Escribir a ${PRIVACY_EMAIL}`}
      onPress={() => Linking.openURL(deletionMailto()).catch(() => undefined)} />
    <View style={styles.hint}>
      <Text style={styles.hintIcon}>📄</Text>
      <Text type="small" themeColor="textSecondary" style={{ flex: 1 }}>
        También puedes solicitarlo sin abrir la app en ecopillco.com/eliminar-cuenta
      </Text>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hintIcon: { fontSize: 14, lineHeight: 20 },
});

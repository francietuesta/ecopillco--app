import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { useSession } from '@/lib/session';
import { softShadow, UI } from '@/constants/theme';

export function SessionAction() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <View style={styles.wrap}>
    <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Cerrando sesión' : 'Cerrar sesión'}
      disabled={busy} hitSlop={8} onPress={async () => {
        setBusy(true); setError('');
        try { await signOut(); } catch { setError('Intenta de nuevo'); } finally { setBusy(false); }
      }} style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}>
      {busy ? <ActivityIndicator color={UI.primaryDark} /> : <Text style={styles.icon}>🚪</Text>}
    </Pressable>
    {error ? <Text type="small" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', maxWidth: 120 },
  button: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  icon: { fontSize: 19, lineHeight: 25 },
  error: { color: UI.danger, marginTop: 4 },
});

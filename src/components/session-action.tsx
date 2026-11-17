import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { useSession } from '@/lib/session';
import { UI } from '@/constants/theme';

export function SessionAction() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <View style={{ maxWidth: 110 }}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={async () => {
      setBusy(true); setError('');
      try { await signOut(); } catch { setError('Intenta de nuevo'); } finally { setBusy(false); }
    }} style={{ padding: 12, borderRadius: 14, backgroundColor: UI.surface, minHeight: 44 }}>
      <Text type="smallBold" style={{ color: UI.primary }}>{busy ? 'Saliendo…' : 'Salir ↗'}</Text>
    </Pressable>{error ? <Text type="small" style={{ color: UI.danger }}>{error}</Text> : null}
  </View>;
}

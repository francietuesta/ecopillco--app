import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { UI } from '@/constants/theme';
import { fetchBannerNotice, type AppNotification, type NoticeBannerLocation } from '@/lib/notifications';
import { useSession } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';

/**
 * Franja discreta para los avisos masivos marcados como "banner" desde el panel.
 * Se inserta como un bloque más del contenido de la pantalla elegida, así que no
 * tapa el encabezado, la navegación ni cambia la distribución existente. Si no
 * hay banner para esa ubicación (o falta la migración), no renderiza nada.
 */
export function NoticeBanner({ location }: { location: NoticeBannerLocation }) {
  const { profile } = useSession();
  const [notice, setNotice] = useState<AppNotification | null>(null);

  useEffect(() => {
    let active = true;
    void fetchBannerNotice(location)
      .then((item) => { if (active) setNotice(item); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [location]);

  if (!notice) return null;

  return <Pressable accessibilityRole="button" accessibilityLabel={`Aviso destacado: ${notice.titulo}`}
    onPress={() => {
      if (!profile) { goToLogin('register'); return; }
      router.push('/notifications');
    }}
    style={({ pressed }) => [styles.banner, pressed && { opacity: 0.9 }]}>
    <View style={styles.iconWrap}><Text style={styles.icon}>📌</Text></View>
    {notice.imagen_url
      ? <Image source={{ uri: notice.imagen_url }} style={styles.thumb}
        accessibilityLabel={`Imagen del aviso: ${notice.titulo}`} resizeMode="cover" />
      : null}
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <Text type="smallBold" numberOfLines={1} style={styles.title}>{notice.titulo}</Text>
      <Text type="small" themeColor="textSecondary" numberOfLines={1} style={styles.body}>{notice.contenido}</Text>
    </View>
    <Text style={styles.arrow}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: UI.tint, borderWidth: 1, borderColor: UI.tintStrong,
    borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12,
  },
  iconWrap: {
    width: 30, height: 30, borderRadius: 10, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
  icon: { fontSize: 14, lineHeight: 19 },
  thumb: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#E6EBF3' },
  title: { color: UI.primaryDark, fontSize: 12.5 },
  body: { fontSize: 11.5, lineHeight: 16 },
  arrow: { fontSize: 20, lineHeight: 24, color: UI.primary, fontWeight: '800' },
});

import { NativeTabs } from 'expo-router/native-tabs';
import { useColorScheme, View, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <View style={styles.container}>
      {/* Banner Promocional Fijo (Solo en vista móvil) */}
      {Platform.OS !== 'web' && (
        <View style={styles.promoBanner}>
          <View style={styles.promoContent}>
            <ThemedText type="smallBold" style={styles.promoTitle}>🏷️ Promociones locales</ThemedText>
            <ThemedText type="small" style={styles.promoDesc}>Canjea descuentos por reciclar.</ThemedText>
          </View>
          <TouchableOpacity style={styles.promoBtn} onPress={() => router.push('/promotions')}>
            <ThemedText style={styles.promoBtnText}>Ver ofertas</ThemedText>
          </TouchableOpacity>
        </View>
      )}

      <NativeTabs
        backgroundColor={colors.background}
        indicatorColor={colors.backgroundElement}
        labelStyle={{ selected: { color: '#0F62D6' } }}>
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Inicio</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require('@/assets/images/tabIcons/home.png')}
            renderingMode="template"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="news">
          <NativeTabs.Trigger.Label>Noticias</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require('@/assets/images/tabIcons/explore.png')}
            renderingMode="template"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="works">
          <NativeTabs.Trigger.Label>Obras</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require('@/assets/images/tabIcons/explore.png')}
            renderingMode="template"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="promotions">
          <NativeTabs.Trigger.Label>Promos</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require('@/assets/images/tabIcons/explore.png')}
            renderingMode="template"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="rating">
          <NativeTabs.Trigger.Label>Calificación</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            src={require('@/assets/images/tabIcons/explore.png')}
            renderingMode="template"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  promoBanner: {
    flexDirection: 'row',
    backgroundColor: '#072F6B',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#0F62D6',
  },
  promoContent: {
    flex: 1,
  },
  promoTitle: {
    color: '#fff',
    fontSize: 13,
  },
  promoDesc: {
    color: '#CFE2FD',
    fontSize: 11,
  },
  promoBtn: {
    backgroundColor: '#fff',
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 6,
  },
  promoBtnText: {
    color: '#0F62D6',
    fontWeight: 'bold',
    fontSize: 12,
  },
});

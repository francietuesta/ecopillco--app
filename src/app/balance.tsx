import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { CitizenBalanceCard } from '@/components/citizen-balance-card';
import { AppButton, AppScreen, CitizenNav, Notice, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { goToLogin } from '@/lib/auth-gate';
import { useSession } from '@/lib/session';

/**
 * Reporte del saldo ecológico del ciudadano. Se abre desde el menú ☰ y muestra
 * los kilos, eco-puntos y entregas de segregación, además del enlace para
 * vincular el código si la cuenta todavía no está empadronada.
 */
export default function BalanceScreen() {
  const { profile } = useSession();
  const goToPromotions = useCallback(() => router.push('/promotions'), []);
  const goToAccount = useCallback(() => {
    if (!profile?.id) { goToLogin('register'); return; }
    router.push('/account');
  }, [profile?.id]);

  return <AppScreen title="Mi saldo ecológico" subtitle="Pillcomarca · Segregación en origen"
    footer={<CitizenNav active="Inicio" />}>
    <View style={styles.hero}>
      <View style={styles.heroIcon}><Text style={styles.heroEmoji}>♻️</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">Tus puntos por segregación</Text>
        <Text type="small" themeColor="textSecondary">
          Aquí se acumulan los kilos y eco-puntos de las entregas que el camión registra con tu código.
        </Text>
      </View>
    </View>

    <SectionTitle>Saldo acumulado</SectionTitle>
    {profile?.id ? <CitizenBalanceCard userId={profile.id} userEmail={profile.email} /> : (
      <Notice>Inicia sesión para consultar tu saldo ecológico.</Notice>
    )}

    <View style={styles.actions}>
      <AppButton icon="🎁" title="Ver beneficios disponibles" onPress={goToPromotions} />
      <AppButton variant="secondary" icon="👤" title="Ver datos de mi cuenta" onPress={goToAccount} />
    </View>

    <Notice>
      Los eco-puntos se acumulan con cada entrega de segregación registrada por el equipo de recolección.
      Si aún no tienes código, puedes vincularlo desde la tarjeta de saldo.
    </Notice>
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 13 },
  heroIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 24, lineHeight: 30 },
  actions: { gap: 8 },
});

import { useEffect, useState } from 'react';
import { AppState, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { cardShadow } from '@/constants/theme';
import {
  CAMPAIGN_UI, campaignAudienceMeta, campaignDateRange, campaignTypeMeta, frequencyLabel,
  loadCampaigns, markCampaignShown, pickCampaignForUser, resetCampaignSession,
  type Campaign,
} from '@/lib/campaigns';
import { playNotificationSound } from '@/lib/notification-sound';

/**
 * Popup of Module 4 for citizens and drivers. It loads the campaigns, chooses
 * the first one that is live, targeted to the role and due according to the
 * configured frequency, and marks it as seen before opening. Advertising
 * failures never block the app.
 *
 * Campaigns set to "every app start" are shown again when the app comes back
 * from the background, matching what the administrator configured.
 */
export function CampaignPopup({ userId, role = 'ciudadano' }: {
  userId: string;
  role?: 'ciudadano' | 'conductor';
}) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [visible, setVisible] = useState(false);
  const [check, setCheck] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { campaigns } = await loadCampaigns();
        const next = await pickCampaignForUser(userId, campaigns, role);
        if (!active || !next) return;
        await markCampaignShown(userId, next);
        if (!active) return;
        setCampaign(next);
        setVisible(true);
        // Cada pop-up visible reproduce el chime de aviso de la app.
        playNotificationSound();
      } catch {
        // Publicidad no crítica: si falla, la app sigue funcionando.
      }
    })();
    return () => { active = false; };
  }, [userId, role, check]);

  // Each return to the app starts a new display session, so "every app start"
  // campaigns appear again. Other frequencies are still gated by their timestamps.
  useEffect(() => {
    let background = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') { background = true; return; }
      if (!background) return;
      background = false;
      resetCampaignSession();
      setCheck((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  const close = () => {
    setVisible(false);
    setCampaign(null);
  };

  const openAction = async () => {
    const url = campaign?.ctaUrl.trim() || '';
    close();
    if (!url) return;
    if (url.startsWith('/')) {
      router.push(url as Href);
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      // Un enlace externo inválido no debe romper la pantalla del ciudadano.
    }
  };

  if (!campaign) return null;
  const meta = campaignTypeMeta(campaign.type);
  const hasLink = !!campaign.ctaUrl.trim();
  const actionLabel = campaign.ctaLabel.trim() || (hasLink ? 'Ver más' : 'Entendido');

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <View style={styles.overlay}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View accessibilityViewIsModal accessibilityLabel={`Campaña ${meta.label}: ${campaign.title}`} style={styles.card}>
          <View style={styles.head}>
            <View style={[styles.typeBadge, { backgroundColor: meta.tint }]}>
              <Text style={[styles.typeText, { color: meta.color }]}>{meta.icon}  {meta.label}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar campaña" hitSlop={8}
              onPress={close} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {campaign.imageUrl ? <Image source={{ uri: campaign.imageUrl }} style={styles.banner}
            resizeMode="cover" accessibilityLabel="Imagen de la campaña" /> : null}

          <View style={styles.body}>
            <Text style={styles.title}>{campaign.title}</Text>
            <Text style={styles.content}>{campaign.content}</Text>

            <View style={styles.metaBox}>
              <View style={styles.metaRow}>
                <Text style={styles.metaIcon}>🗓️</Text>
                <Text style={styles.metaText}>Vigencia: {campaignDateRange(campaign)}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaIcon}>🔔</Text>
                <Text style={styles.metaText}>{frequencyLabel(campaign.frequency, campaign.intervalMinutes)}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaIcon}>👥</Text>
                <Text style={styles.metaText}>Dirigido a: {campaignAudienceMeta(campaign.audience).short}</Text>
              </View>
            </View>

            <View style={styles.actions}>
              <AppButton color={CAMPAIGN_UI.primary} title={actionLabel}
                icon={hasLink ? '→' : undefined}
                onPress={() => { if (hasLink) void openAction(); else close(); }} />
              {hasLink ? <AppButton variant="secondary" title="Cerrar" onPress={close} /> : null}
            </View>

            <Text style={styles.footnote}>Municipalidad Distrital de Pillcomarca · EcoPillco</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.58)' },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%', maxWidth: 420, backgroundColor: CAMPAIGN_UI.surface,
    borderRadius: 16, borderWidth: 1, borderColor: CAMPAIGN_UI.border,
    overflow: 'hidden', ...cardShadow,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 12 },
  typeBadge: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  typeText: { fontSize: 11.5, lineHeight: 16, fontWeight: '800', letterSpacing: 0.2 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: CAMPAIGN_UI.background, borderWidth: 1, borderColor: CAMPAIGN_UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: CAMPAIGN_UI.muted },
  banner: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#E6EBF3' },
  body: { padding: 18, paddingTop: 14, gap: 12 },
  title: { color: CAMPAIGN_UI.ink, fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5 },
  content: { color: '#334155', fontSize: 14.5, lineHeight: 21 },
  metaBox: { backgroundColor: CAMPAIGN_UI.background, borderRadius: 12, padding: 12, gap: 7 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metaIcon: { fontSize: 13, lineHeight: 19 },
  metaText: { flex: 1, color: CAMPAIGN_UI.muted, fontSize: 11.5, lineHeight: 17, fontWeight: '600' },
  actions: { gap: 8, marginTop: 2 },
  footnote: { color: '#94A3B8', fontSize: 10.5, lineHeight: 15, textAlign: 'center', fontWeight: '600' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
});

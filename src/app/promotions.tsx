import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, CitizenNav, EmptyState, HeroCard, SearchBar, SectionTitle } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { cardShadow, UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';
import { formatPoints, loadCitizenBalance, type CitizenBalance } from '@/lib/citizen-balance';
import {
  BENEFIT_CATEGORIES, BENEFIT_DISTRICTS,
  benefitCategoryMeta, benefitDateRange, isBenefitLive, loadBenefitCampaigns,
  seedBenefitCampaigns, type BenefitCampaign,
} from '@/lib/benefit-campaigns';
import { useSession } from '@/lib/session';
import { formatKg } from '@/lib/waste-typing';

const CATEGORY_LABELS = ['Todas', ...BENEFIT_CATEGORIES.map((item) => item.label)];

export default function PromotionsScreen() {
  const { profile } = useSession();
  const loadBalance = useCallback(
    () => loadCitizenBalance(profile?.id, profile?.email),
    [profile?.id, profile?.email],
  );
  const { data: balance } = useRemoteData<CitizenBalance | null>(loadBalance, null);
  const [campaigns, setCampaigns] = useState<BenefitCampaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [district, setDistrict] = useState('Pillcomarca');
  const [filter, setFilter] = useState('Todas');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<BenefitCampaign | null>(null);

  useEffect(() => {
    let active = true;
    void loadBenefitCampaigns()
      .then((result) => { if (active) setCampaigns(result.campaigns); })
      .catch(() => { if (active) setCampaigns(seedBenefitCampaigns()); })
      .finally(() => { if (active) setLoadingCampaigns(false); });
    return () => { active = false; };
  }, []);

  const query = search.trim().toLowerCase();
  const visible = campaigns.filter((campaign) => isBenefitLive(campaign)
    && campaign.district === district
    && (filter === 'Todas' || benefitCategoryMeta(campaign.category).label === filter)
    && (!query || `${campaign.store} ${campaign.description} ${campaign.discount} ${campaign.code}`
      .toLowerCase().includes(query)));
  const balanceDemo = balance?.source === 'demo';

  return <AppScreen title="Beneficios" subtitle="Canjea con tu comunidad" footer={<CitizenNav active="Beneficios" />}>
    <NoticeBanner location="beneficios" />
    <HeroCard>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.heroTag}>COMUNIDAD ECOPILLCO</Text>
          <Text style={styles.heroTitle}>Cuidar tu ciudad{'\n'}vale mucho.</Text>
          <Text style={styles.heroText}>Comercios e iniciativas que premian tus buenas acciones.</Text>
        </View>
        <Text style={styles.heroEmoji}>🎁</Text>
      </View>
      <View style={styles.heroPill}>
        <Text style={styles.heroPillText}>✦ {visible.length} beneficio(s) disponible(s)</Text>
      </View>
    </HeroCard>

    <Card style={styles.pointsCard}>
      <View style={styles.pointsRow}>
        <View style={styles.pointsIcon}><Text style={styles.pointsEmoji}>♻️</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="smallBold">{balance ? `${formatPoints(balance.points)} eco-puntos acumulados` : 'Consultando eco-puntos…'}</Text>
          <Text type="small" themeColor="textSecondary">
            {!balance
              ? 'Estamos revisando tus entregas de segregación.'
              : balanceDemo
                ? 'Vincula tu DNI en Inicio para ver tu saldo real.'
                : `${formatKg(balance.totalKg)} kg de segregación · DNI ${balance.codigo}`}
          </Text>
        </View>
        <Badge tone={!balance ? 'gray' : balanceDemo ? 'amber' : 'green'} dot>
          {!balance ? 'Consultando' : balanceDemo ? 'Ejemplo' : 'Al día'}
        </Badge>
      </View>
      <Text type="small" style={styles.pointsHelp}>
        Los eco-puntos se acumulan con cada entrega de segregación registrada por el camión.
        El catálogo de canjes se habilitará con la tarifa oficial del servicio.
      </Text>
    </Card>

    <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar productos o comercios" />

    <View style={{ gap: 10 }}>
      <Text type="smallBold" style={styles.filterLabel}>Explora por distrito</Text>
      <Chips values={BENEFIT_DISTRICTS} value={district} onChange={setDistrict} />
    </View>
    <Chips values={CATEGORY_LABELS} value={filter} onChange={setFilter} />

    <SectionTitle action={<Badge tone="gray" dot>Referencia</Badge>}>Todos los beneficios</SectionTitle>

    {loadingCampaigns ? <ActivityIndicator color={UI.primary} /> : visible.length ? <View style={styles.grid}>{visible.map((campaign) => {
      const category = benefitCategoryMeta(campaign.category);
      return <Card key={campaign.id} style={styles.card}>
        {campaign.imageUrl ? <Image source={{ uri: campaign.imageUrl }} style={styles.cardBanner}
          accessibilityLabel={`Banner de ${campaign.store}`} resizeMode="cover" /> : null}
        <View style={styles.cardTop}>
          <View style={[styles.icon, { backgroundColor: category.tint }]}>
            <Text style={styles.iconText}>{category.icon}</Text>
          </View>
          <View style={styles.discountTag}><Text style={styles.discountTagText}>beneficio</Text></View>
        </View>
        <Text style={styles.discount} numberOfLines={2}>{campaign.discount}</Text>
        <Text type="smallBold" numberOfLines={2} style={styles.store}>{campaign.store}</Text>
        {campaign.description ? <Text type="small" themeColor="textSecondary" numberOfLines={2} style={styles.description}>{campaign.description}</Text> : null}
        <Text style={styles.validity} numberOfLines={1}>{benefitDateRange(campaign)}</Text>
        <AppButton compact variant="outline" title="Ver" onPress={() => setSelected(campaign)} />
      </Card>;
    })}</View>
      : <EmptyState title="Pronto habrá más beneficios" description="No hay campañas activas para este distrito y categoría. Explora otra selección." />}

    <View style={styles.ecoNote}>
      <Text style={styles.ecoNoteIcon}>♻️</Text>
      <Text style={styles.ecoNoteText}>Cada beneficio que eliges apoya un planeta más limpio.</Text>
      <Text style={styles.ecoNoteIcon}>🌿</Text>
    </View>

    <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={styles.overlay}><ScrollView contentContainerStyle={styles.modalScroll}>
        <Card style={styles.modal}>
          {selected?.imageUrl ? <Image source={{ uri: selected.imageUrl }} style={styles.modalBanner}
            accessibilityLabel={`Banner de ${selected.store}`} resizeMode="cover" /> : null}
          <View style={styles.modalIcon}>
            <Text style={styles.modalIconText}>{selected ? benefitCategoryMeta(selected.category).icon : '🎁'}</Text>
          </View>
          <Badge>{selected ? benefitCategoryMeta(selected.category).label : 'Beneficio EcoPillco'}</Badge>
          <Text style={styles.modalDiscount}>{selected?.discount}</Text>
          <Text type="subtitle">{selected?.store}</Text>
          {selected?.description ? <Text themeColor="textSecondary">{selected.description}</Text> : null}
          {selected?.code ? <View style={styles.code}>
            <Text type="small" themeColor="textSecondary">Código del beneficio</Text>
            <Text selectable type="smallBold" style={styles.codeValue}>{selected.code}</Text>
          </View> : null}
          <Text type="small" themeColor="textSecondary">
            {selected ? `Válido del ${benefitDateRange(selected)}.` : ''} Confirma las condiciones y vigencia con el comercio antes de usarlo.
          </Text>
          <AppButton title="Entendido" onPress={() => setSelected(null)} />
        </Card></ScrollView></View>
    </Modal>
  </AppScreen>;
}

const styles = StyleSheet.create({
  pointsCard: { gap: 10, paddingVertical: 14 },
  pointsRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  pointsIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  pointsEmoji: { fontSize: 23, lineHeight: 29 },
  pointsHelp: { color: UI.muted, fontSize: 11, lineHeight: 16 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTag: { color: 'rgba(255,255,255,0.8)', fontSize: 10, lineHeight: 15, fontWeight: '800', letterSpacing: 1.2 },
  heroTitle: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  heroEmoji: { fontSize: 44, lineHeight: 54 },
  heroPill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  heroPillText: { color: '#FFFFFF', fontSize: 11.5, lineHeight: 16, fontWeight: '700' },
  filterLabel: { color: '#3B4F68', fontSize: 13 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexGrow: 1, flexBasis: '45%', padding: 12, gap: 7 },
  cardBanner: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: '#E6EBF3' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 24, lineHeight: 30 },
  discountTag: { backgroundColor: UI.primary, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3 },
  discountTagText: { color: '#FFFFFF', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 0.2 },
  discount: { fontSize: 21, lineHeight: 27, color: UI.primaryDark, fontWeight: '800', letterSpacing: -0.6 },
  store: { fontSize: 13, lineHeight: 18, minHeight: 36 },
  description: { fontSize: 11.5, lineHeight: 16, minHeight: 32 },
  validity: { color: '#8A9CB3', fontSize: 10.5, lineHeight: 15, fontWeight: '600' },

  ecoNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.tint, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  ecoNoteIcon: { fontSize: 15, lineHeight: 20 },
  ecoNoteText: { flex: 1, color: UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '700', textAlign: 'center' },

  overlay: { flex: 1, backgroundColor: 'rgba(10,32,63,0.45)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  modal: { width: '100%', maxWidth: 440, gap: 16, padding: 22, ...cardShadow },
  modalBanner: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: '#E6EBF3' },
  modalIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  modalIconText: { fontSize: 30, lineHeight: 38 },
  modalDiscount: { fontSize: 32, lineHeight: 40, color: UI.primaryDark, fontWeight: '800', letterSpacing: -1 },
  code: { padding: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: UI.tintStrong, backgroundColor: UI.input, borderRadius: 16, gap: 6 },
  codeValue: { fontSize: 16, letterSpacing: 1 },
});

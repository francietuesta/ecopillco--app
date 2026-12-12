import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { useSession } from '@/lib/session';
import {
  BENEFIT_CATEGORIES, BENEFIT_DISTRICTS,
  benefitCategoryMeta, benefitDateRange, benefitStatus,
  deleteBenefitCampaign, draftFromBenefit, emptyBenefitDraft,
  loadBenefitCampaigns, saveBenefitCampaign, sortBenefitCampaigns, validateBenefitDraft,
  type BenefitCampaign, type BenefitCategory, type BenefitDraft, type BenefitSource, type BenefitStatus,
} from '@/lib/benefit-campaigns';
import {
  addDaysToStamp, CAMPAIGN_UI, campaignDateStamp, campaignStatusMeta, uploadCampaignBanner,
} from '@/lib/campaigns';

type BenefitFilter = BenefitStatus | 'todas';

const FILTERS: { id: BenefitFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'activa', label: 'Activas' },
  { id: 'programada', label: 'Programadas' },
  { id: 'vencida', label: 'Vencidas' },
  { id: 'desactivada', label: 'Desactivadas' },
];

/**
 * Administrator panel for the citizen benefits: commercial campaigns with the
 * partner store, discount, code and validity that appear in `/promotions`.
 */
export function BenefitManager() {
  const { profile } = useSession();
  const [campaigns, setCampaigns] = useState<BenefitCampaign[]>([]);
  const [source, setSource] = useState<BenefitSource>('demo');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<BenefitFilter>('todas');
  const [categoryFilter, setCategoryFilter] = useState<BenefitCategory | 'todas'>('todas');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BenefitDraft>(emptyBenefitDraft);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadBenefitCampaigns()
      .then((result) => {
        if (!active) return;
        setCampaigns(result.campaigns);
        setSource(result.source);
      })
      .catch(() => { if (active) setError('No pudimos cargar las campañas. Inténtalo otra vez.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const patch = (values: Partial<BenefitDraft>) => setDraft((current) => ({ ...current, ...values }));

  const openCreate = () => {
    setDraft(emptyBenefitDraft());
    setError('');
    setNotice('');
    setEditing(true);
  };

  const openEdit = (campaign: BenefitCampaign) => {
    setDraft(draftFromBenefit(campaign));
    setError('');
    setNotice('');
    setEditing(true);
  };

  const pickBanner = async () => {
    if (picking || saving) return;
    setPicking(true);
    setError('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a tus fotos para elegir la imagen de la campaña.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.7, allowsEditing: true, aspect: [16, 9], mediaTypes: ['images'],
      });
      if (!result.canceled && result.assets?.[0]) patch({ imageUrl: result.assets[0].uri });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la galería de imágenes.');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (saving || picking) return;
    const problem = validateBenefitDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      let imageUrl = draft.imageUrl?.trim() || null;
      let imageNote = '';
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        const uploaded = await uploadCampaignBanner(imageUrl, profile?.id || 'admin');
        if (uploaded) imageUrl = uploaded;
        else imageNote = ' La imagen quedó solo en este dispositivo; aplica el bucket campanas para sincronizarla.';
      }
      const result = await saveBenefitCampaign({ ...draft, imageUrl });
      setCampaigns((list) => sortBenefitCampaigns([
        result.campaign,
        ...list.filter((item) => item.id !== result.campaign.id),
      ]));
      setEditing(false);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Campaña "${result.campaign.store}" guardada y publicada en Beneficios.${imageNote}`
        : `Campaña "${result.campaign.store}" guardada en este dispositivo. Aplica la migración de campañas de beneficios para sincronizarla con Supabase.${imageNote}`);
    } catch {
      setError('No pudimos guardar la campaña. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (campaign: BenefitCampaign, active: boolean) => {
    if (busy) return;
    setBusy(campaign.id); setError(''); setNotice('');
    try {
      const result = await saveBenefitCampaign({ ...draftFromBenefit(campaign), active });
      setCampaigns((list) => sortBenefitCampaigns([
        result.campaign,
        ...list.filter((item) => item.id !== result.campaign.id),
      ]));
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Campaña ${active ? 'activada' : 'desactivada'} en Supabase.`
        : `Campaña ${active ? 'activada' : 'desactivada'} en este dispositivo. Se sincronizará cuando la sesión tenga permisos administrativos.`);
    } catch {
      setError('No pudimos cambiar el estado de la campaña.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id); setError(''); setNotice('');
    try {
      const result = await deleteBenefitCampaign(id);
      setCampaigns((list) => list.filter((item) => item.id !== id));
      setConfirmId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Campaña eliminada de este dispositivo y de Supabase.'
        : 'Campaña eliminada de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No pudimos eliminar la campaña. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const visible = campaigns.filter((item) =>
    (filter === 'todas' || benefitStatus(item) === filter)
    && (categoryFilter === 'todas' || item.category === categoryFilter));
  const counts = {
    activas: campaigns.filter((item) => benefitStatus(item) === 'activa').length,
    programadas: campaigns.filter((item) => benefitStatus(item) === 'programada').length,
    pausadas: campaigns.filter((item) => ['vencida', 'desactivada'].includes(benefitStatus(item))).length,
  };
  const localImage = !!draft.imageUrl && !/^https?:\/\//i.test(draft.imageUrl);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Módulo 4 · Beneficios</Badge>
        <Text type="subtitle">Campañas</Text>
        <Text type="small" themeColor="textSecondary">
          Crea las promociones de comercios e iniciativas aliadas que los vecinos ven en la sección
          Beneficios de su app, con descuento, código y vigencia.
        </Text>
      </View>
      <AppButton compact icon="＋" title="Nueva campaña" color={CAMPAIGN_UI.primary} onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source === 'demo'
      ? <Notice>Estás viendo campañas de demostración. Aplica la migración de campañas de beneficios para leer y escribir en Supabase.</Notice>
      : source === 'local'
        ? <Notice>Los cambios se guardan en este dispositivo. Para publicarlos al instante en la app del ciudadano, inicia sesión con una cuenta administrativa real y aplica la migración.</Notice>
        : <Notice success>Conectado a Supabase: las campañas activas aparecen en Beneficios para todos los ciudadanos.</Notice>}

    <View style={styles.stats}>
      <Stat value={counts.activas} label="campañas activas" icon="🟢" />
      <Stat value={counts.programadas} label="programadas" icon="🗓️" />
      <Stat value={counts.pausadas} label="vencidas o pausadas" icon="⏸️" />
    </View>

    <SectionTitle action={<Badge tone="gray">{visible.length} campaña(s)</Badge>}>Campañas publicadas en Beneficios</SectionTitle>
    <Chips values={FILTERS.map((item) => item.label)} value={FILTERS.find((item) => item.id === filter)?.label ?? 'Todas'}
      onChange={(label) => setFilter(FILTERS.find((item) => item.label === label)?.id ?? 'todas')} />

    <View style={styles.categoryFilter}>
      <Text type="smallBold" style={styles.formLabel}>Categoría</Text>
      <Chips values={['Todas', ...BENEFIT_CATEGORIES.map((item) => item.label)]}
        value={categoryFilter === 'todas'
          ? 'Todas'
          : BENEFIT_CATEGORIES.find((item) => item.id === categoryFilter)?.label ?? 'Todas'}
        onChange={(label) => {
          if (label === 'Todas') { setCategoryFilter('todas'); return; }
          const match = BENEFIT_CATEGORIES.find((item) => item.label === label);
          if (match) setCategoryFilter(match.id);
        }} />
    </View>

    {loading ? <ActivityIndicator color={CAMPAIGN_UI.primary} /> : visible.length ? visible.map((campaign) => {
      const category = benefitCategoryMeta(campaign.category);
      const status = benefitStatus(campaign);
      const statusMeta = campaignStatusMeta(status);
      return <Card key={campaign.id} style={styles.campaignCard}>
        <View style={styles.cardHead}>
          <View style={[styles.typeIcon, { backgroundColor: category.tint }]}>
            <Text style={styles.typeEmoji}>{category.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={styles.badges}>
              <Badge tone="blue">{category.label}</Badge>
              <Badge tone="gray">📍 {campaign.district}</Badge>
              <Badge tone={statusMeta.tone} dot={status === 'activa'}>{statusMeta.label}</Badge>
            </View>
            <Text style={styles.cardTitle} numberOfLines={2}>{campaign.discount} · {campaign.store}</Text>
          </View>
          {campaign.imageUrl ? <Image source={{ uri: campaign.imageUrl }} style={styles.thumbnail}
            accessibilityLabel="Imagen de la campaña" resizeMode="cover" /> : null}
        </View>

        {campaign.description ? <Text style={styles.cardContent} numberOfLines={3}>{campaign.description}</Text> : null}

        <View style={styles.metaBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🗓️</Text>
            <Text style={styles.metaText}>{benefitDateRange(campaign)}</Text>
          </View>
          {campaign.code ? <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🏷️</Text>
            <Text style={styles.metaText} numberOfLines={1}>Código: {campaign.code}</Text>
          </View> : null}
        </View>

        <View style={styles.actionRow}>
          <AppButton compact variant={campaign.active ? 'secondary' : 'primary'}
            color={campaign.active ? undefined : CAMPAIGN_UI.primary}
            title={campaign.active ? 'Desactivar' : 'Activar'}
            loading={busy === campaign.id} disabled={!!deleting || (!!busy && busy !== campaign.id)}
            onPress={() => void changeActive(campaign, !campaign.active)} />
          <AppButton compact variant="secondary" title="Editar" disabled={!!busy || !!deleting} onPress={() => openEdit(campaign)} />
          <AppButton compact variant="danger" title="Eliminar" loading={deleting === campaign.id}
            disabled={!!busy || (!!deleting && deleting !== campaign.id)} onPress={() => setConfirmId(campaign.id)} />
        </View>

        {confirmId === campaign.id ? <View style={styles.confirmBox}>
          <Text type="small" style={{ flex: 1 }}>¿Eliminar esta campaña? Dejará de mostrarse en Beneficios.</Text>
          <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === campaign.id}
            onPress={() => void remove(campaign.id)} />
          <AppButton compact variant="secondary" title="Cancelar" disabled={deleting === campaign.id}
            onPress={() => setConfirmId(null)} />
        </View> : null}
      </Card>;
    }) : <EmptyState icon="🎁" title="Sin campañas en esta vista"
      description="Crea una nueva campaña o cambia el filtro para revisar las existentes." />}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Módulo 4 · Beneficios</Badge>
              <Text type="title">{draft.id ? 'Editar campaña' : 'Nueva campaña'}</Text>
              <Text type="small" themeColor="textSecondary">
                Este beneficio aparecerá en la sección Beneficios de la app del ciudadano mientras esté activo y vigente.
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar formulario" disabled={saving}
              onPress={() => setEditing(false)} style={styles.closeButton}>
              <Text style={styles.closeIcon}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Comercio o iniciativa</Text>
            <Field icon="🏪" placeholder="Ej. EcoMarket Los Pinos" maxLength={120}
              value={draft.store} onChangeText={(store) => patch({ store })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Beneficio o descuento</Text>
            <Field icon="🎁" placeholder='Ej. 15% OFF o "Ingreso libre"' maxLength={60}
              value={draft.discount} onChangeText={(discount) => patch({ discount })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Descripción</Text>
            <Field multiline icon="📝" placeholder="En productos ecológicos y biodegradables…" maxLength={500}
              value={draft.description} onChangeText={(description) => patch({ description })} editable={!saving} />
            <Text type="small" style={styles.hint}>Máximo 500 caracteres.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Categoría</Text>
            <Chips values={BENEFIT_CATEGORIES.map((item) => item.label)}
              value={benefitCategoryMeta(draft.category).label}
              onChange={(label) => {
                const match = BENEFIT_CATEGORIES.find((item) => item.label === label);
                if (match) patch({ category: match.id });
              }} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Distrito</Text>
            <Chips values={BENEFIT_DISTRICTS} value={BENEFIT_DISTRICTS.includes(draft.district) ? draft.district : ''}
              onChange={(district) => patch({ district })} />
            <Field icon="📍" placeholder="Pillcomarca" maxLength={60}
              value={draft.district} onChangeText={(district) => patch({ district })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Vigencia por fechas</Text>
            <View style={styles.dateRow}>
              <View style={styles.dateField}>
                <Field label="Fecha de inicio" icon="📅" placeholder="AAAA-MM-DD" maxLength={10}
                  autoCapitalize="none" value={draft.startDate}
                  onChangeText={(value) => patch({ startDate: value.trim() })} editable={!saving} />
              </View>
              <View style={styles.dateField}>
                <Field label="Fecha de fin" icon="🏁" placeholder="AAAA-MM-DD" maxLength={10}
                  autoCapitalize="none" value={draft.endDate}
                  onChangeText={(value) => patch({ endDate: value.trim() })} editable={!saving} />
              </View>
            </View>
            <Text type="small" style={styles.hint}>Usa el formato AAAA-MM-DD. La fecha de fin incluye todo el día.</Text>
            <Chips values={['Hoy', '7 días', '30 días', '90 días']} value=""
              onChange={(value) => patch({
                endDate: value === 'Hoy' ? campaignDateStamp() : addDaysToStamp(Number.parseInt(value, 10)),
              })} />
            <Text type="small" style={styles.hint}>Atajos para la fecha de fin.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Código del beneficio (opcional)</Text>
            <Field icon="🏷️" placeholder="Ej. ECO-PINOS-15" autoCapitalize="characters" maxLength={60}
              value={draft.code} onChangeText={(code) => patch({ code })} editable={!saving} />
            <Text type="small" style={styles.hint}>El ciudadano muestra este código al comercio para canjearlo.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Imagen o banner promocional (opcional)</Text>
            {draft.imageUrl ? <Image source={{ uri: draft.imageUrl }} style={styles.preview}
              accessibilityLabel="Vista previa del banner" resizeMode="cover" /> :
              <View style={styles.previewEmpty}>
                <Text style={styles.previewIcon}>🖼️</Text>
                <Text type="small" style={{ color: CAMPAIGN_UI.muted }}>Sin imagen seleccionada</Text>
              </View>}
            <View style={styles.imageActions}>
              <AppButton compact variant="secondary" title={picking ? 'Abriendo galería…' : 'Elegir imagen'}
                loading={picking} disabled={saving} onPress={() => void pickBanner()} />
              {draft.imageUrl ? <AppButton compact variant="secondary" title="Quitar imagen"
                disabled={saving || picking} onPress={() => patch({ imageUrl: null })} /> : null}
            </View>
            <Field icon="🔗" placeholder="https://… (opcional)" autoCapitalize="none" autoCorrect={false}
              value={draft.imageUrl && /^https?:\/\//i.test(draft.imageUrl) ? draft.imageUrl : ''}
              onChangeText={(value) => patch({ imageUrl: value.trim() || null })} editable={!saving} />
            <Text type="small" style={styles.hint}>
              {localImage
                ? 'Imagen seleccionada desde este dispositivo. Se intentará subir al bucket campanas al guardar.'
                : 'Sube un banner 16:9 o pega una URL pública de imagen.'}
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Estado de la campaña</Text>
            <Chips values={['Activa', 'Inactiva']} value={draft.active ? 'Activa' : 'Inactiva'}
              onChange={(value) => patch({ active: value === 'Activa' })} />
            <Text type="small" style={styles.hint}>Solo las campañas activas y dentro de su vigencia se muestran en Beneficios.</Text>
          </View>
        </ScrollView>

        <View style={styles.modalFooter}>
          <AppButton color={CAMPAIGN_UI.primary} title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear campaña'}
            loading={saving} disabled={picking} onPress={() => void submit()} />
          <AppButton variant="secondary" title="Cancelar" disabled={saving} onPress={() => setEditing(false)} />
        </View>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryFilter: { gap: 8 },

  campaignCard: {
    gap: 12, borderRadius: 16, backgroundColor: CAMPAIGN_UI.surface,
    borderColor: CAMPAIGN_UI.border,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  typeIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  typeEmoji: { fontSize: 22, lineHeight: 28 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  cardTitle: { color: CAMPAIGN_UI.ink, fontSize: 17, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3 },
  thumbnail: { width: 66, height: 66, borderRadius: 12, backgroundColor: '#E6EBF3' },
  cardContent: { color: '#334155', fontSize: 13.5, lineHeight: 20 },
  metaBox: { backgroundColor: CAMPAIGN_UI.background, borderRadius: 12, padding: 11, gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metaIcon: { fontSize: 13, lineHeight: 19 },
  metaText: { flex: 1, color: CAMPAIGN_UI.muted, fontSize: 11.5, lineHeight: 17, fontWeight: '600' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  confirmBox: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8,
    backgroundColor: CAMPAIGN_UI.dangerTint, borderRadius: 12, padding: 10,
  },

  modalScreen: { flex: 1, backgroundColor: CAMPAIGN_UI.background },
  modalContent: { padding: 18, paddingBottom: 28, gap: 18 },
  modalHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeButton: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: CAMPAIGN_UI.surface,
    borderWidth: 1, borderColor: CAMPAIGN_UI.border, alignItems: 'center', justifyContent: 'center',
  },
  closeIcon: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: CAMPAIGN_UI.muted },
  formGroup: { gap: 9 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  hint: { color: CAMPAIGN_UI.muted, fontSize: 11.5, lineHeight: 16 },
  preview: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14, backgroundColor: '#E6EBF3' },
  previewEmpty: {
    width: '100%', aspectRatio: 16 / 9, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed',
    borderColor: CAMPAIGN_UI.border, backgroundColor: CAMPAIGN_UI.surface,
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  previewIcon: { fontSize: 26, lineHeight: 32 },
  imageActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateField: { flex: 1, minWidth: 0 },
  modalFooter: {
    padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1,
    borderTopColor: CAMPAIGN_UI.border, backgroundColor: CAMPAIGN_UI.surface,
  },
});

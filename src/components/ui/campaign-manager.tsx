import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { pickImageFromLibrary } from '@/lib/pick-image';
import { pickPdfFile } from '@/lib/pick-file';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat } from '@/components/ui/app-ui';
import { useSession } from '@/lib/session';
import {
  CAMPAIGN_AUDIENCES, CAMPAIGN_FREQUENCIES, CAMPAIGN_INTERVAL_DEFAULT, CAMPAIGN_INTERVAL_MAX, CAMPAIGN_INTERVAL_MIN,
  CAMPAIGN_TYPES, CAMPAIGN_UI,
  addDaysToStamp, campaignAudienceMeta, campaignDateRange, campaignDateStamp, campaignStatus, campaignStatusMeta,
  campaignTypeMeta, deleteCampaign, draftFromCampaign, emptyCampaignDraft, formatInterval,
  frequencyLabel, loadCampaigns, saveCampaign, sortCampaigns, uploadCampaignBanner, uploadCampaignPdf,
  validateCampaignDraft, type Campaign, type CampaignAudience, type CampaignDraft, type CampaignSource, type CampaignStatus,
} from '@/lib/campaigns';

type CampaignFilter = CampaignStatus | 'todas';
type AudienceFilter = CampaignAudience | 'todas';

const FILTERS: { id: CampaignFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'activa', label: 'Activas' },
  { id: 'programada', label: 'Programadas' },
  { id: 'vencida', label: 'Vencidas' },
  { id: 'desactivada', label: 'Desactivadas' },
];

const AUDIENCE_FILTERS: { id: AudienceFilter; label: string }[] = [
  { id: 'todas', label: 'Todos' },
  { id: 'ciudadano', label: 'Ciudadanos' },
  { id: 'conductor', label: 'Conductores' },
];

/** Atajos para la frecuencia "cada cierto tiempo". */
const INTERVAL_SHORTCUTS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hora' },
  { minutes: 120, label: '2 horas' },
  { minutes: 360, label: '6 horas' },
  { minutes: 720, label: '12 horas' },
  { minutes: 1440, label: '24 horas' },
];

/**
 * Administrator panel for Module 4: create, edit, activate/deactivate and
 * delete popup campaigns, including their banner, frequency and date range.
 */
export function CampaignManager() {
  const { profile } = useSession();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [source, setSource] = useState<CampaignSource>('demo');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<CampaignFilter>('todas');
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>('todas');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<CampaignDraft>(emptyCampaignDraft);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickingPdf, setPickingPdf] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void loadCampaigns()
      .then((result) => {
        if (!active) return;
        setCampaigns(result.campaigns);
        setSource(result.source);
      })
      .catch(() => { if (active) setError('No pudimos cargar los pop-ups. Inténtalo otra vez.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const patch = (values: Partial<CampaignDraft>) => setDraft((current) => ({ ...current, ...values }));

  const openCreate = () => {
    setDraft(emptyCampaignDraft());
    setError('');
    setNotice('');
    setEditing(true);
  };

  const openEdit = (campaign: Campaign) => {
    setDraft(draftFromCampaign(campaign));
    setError('');
    setNotice('');
    setEditing(true);
  };

  const pickBanner = async () => {
    if (picking || saving) return;
    setPicking(true);
    setError('');
    try {
      const picked = await pickImageFromLibrary({ aspect: [16, 9] });
      if (picked) patch({ imageUrl: picked.uri });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la galería de imágenes.');
    } finally {
      setPicking(false);
    }
  };

  const pickPdf = async () => {
    if (pickingPdf || saving) return;
    setPickingPdf(true);
    setError('');
    try {
      const picked = await pickPdfFile();
      if (picked) patch({ pdfUrl: picked.uri, pdfName: picked.name });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir el selector de archivos.');
    } finally {
      setPickingPdf(false);
    }
  };

  const submit = async () => {
    if (saving || picking || pickingPdf) return;
    const problem = validateCampaignDraft(draft);
    if (problem) { setError(problem); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      let imageUrl = draft.imageUrl?.trim() || null;
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
        const uploaded = await uploadCampaignBanner(imageUrl, profile?.id || 'admin');
        if (!uploaded) {
          setError('No pudimos subir la imagen. Usa un JPG o PNG de menos de 5 MB e inténtalo otra vez.');
          return;
        }
        imageUrl = uploaded;
      }
      let pdfUrl = draft.pdfUrl?.trim() || null;
      if (pdfUrl && !/^https?:\/\//i.test(pdfUrl)) {
        const uploaded = await uploadCampaignPdf(pdfUrl, profile?.id || 'admin');
        if (!uploaded) {
          setError('No pudimos subir el PDF. Usa un archivo PDF de menos de 10 MB, revisa tu conexión y confirma que la migración del PDF esté aplicada en Supabase.');
          return;
        }
        pdfUrl = uploaded;
      }
      const result = await saveCampaign({ ...draft, imageUrl, pdfUrl });
      setCampaigns((list) => sortCampaigns([
        result.campaign,
        ...list.filter((item) => item.id !== result.campaign.id),
      ]));
      setEditing(false);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Pop-up "${result.campaign.title}" guardado y sincronizado con Supabase.`
        : `Pop-up "${result.campaign.title}" guardado en este dispositivo. Aplica la migración del Módulo 4 para sincronizarlo con Supabase.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos guardar la campaña. Inténtalo otra vez.');
    } finally {
      setSaving(false);
    }
  };

  const changeActive = async (campaign: Campaign, active: boolean) => {
    if (busy) return;
    setBusy(campaign.id); setError(''); setNotice('');
    try {
      const result = await saveCampaign({ ...draftFromCampaign(campaign), active });
      setCampaigns((list) => sortCampaigns([
        result.campaign,
        ...list.filter((item) => item.id !== result.campaign.id),
      ]));
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? `Pop-up ${active ? 'activado' : 'desactivado'} en Supabase.`
        : `Pop-up ${active ? 'activado' : 'desactivado'} en este dispositivo. Se sincronizará cuando la sesión tenga permisos administrativos.`);
    } catch {
      setError('No pudimos cambiar el estado del pop-up.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id); setError(''); setNotice('');
    try {
      const result = await deleteCampaign(id);
      setCampaigns((list) => list.filter((item) => item.id !== id));
      setConfirmId(null);
      setSource(result.synced ? 'supabase' : 'local');
      setNotice(result.synced
        ? 'Pop-up eliminado de este dispositivo y de Supabase.'
        : 'Pop-up eliminado de este dispositivo. La copia remota se borrará cuando la sesión tenga permisos de administrador en Supabase.');
    } catch {
      setError('No pudimos eliminar el pop-up. Inténtalo otra vez.');
    } finally {
      setDeleting(null);
    }
  };

  const visible = campaigns.filter((item) =>
    (filter === 'todas' || campaignStatus(item) === filter)
    && (audienceFilter === 'todas'
      || item.audience === audienceFilter
      // Un pop-up para "todos" también llega a ciudadanos y conductores.
      || item.audience === 'todos'));
  const counts = {
    actividad: campaigns.filter((item) => campaignStatus(item) === 'activa').length,
    programadas: campaigns.filter((item) => campaignStatus(item) === 'programada').length,
    vencidas: campaigns.filter((item) => campaignStatus(item) === 'vencida').length,
    desactivadas: campaigns.filter((item) => campaignStatus(item) === 'desactivada').length,
  };
  const selectedType = CAMPAIGN_TYPES.find((item) => item.id === draft.type) ?? CAMPAIGN_TYPES[0];
  const selectedAudience = campaignAudienceMeta(draft.audience);
  const selectedFrequency = CAMPAIGN_FREQUENCIES.find((item) => item.id === draft.frequency) ?? CAMPAIGN_FREQUENCIES[0];
  const localImage = !!draft.imageUrl && !/^https?:\/\//i.test(draft.imageUrl);
  const localPdf = !!draft.pdfUrl && !/^https?:\/\//i.test(draft.pdfUrl);

  return <View style={styles.wrap}>
    <View style={styles.titleRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Módulo 4 · Mensajes emergentes</Badge>
        <Text type="subtitle">Pop-ups</Text>
        <Text type="small" themeColor="textSecondary">
          Crea mensajes emergentes para informar, educar o promocionar iniciativas del distrito.
          Elige si se dirigen a ciudadanos, a conductores o a ambos y con qué frecuencia se muestran.
        </Text>
      </View>
      <AppButton compact icon="＋" title="Nuevo pop-up" color={CAMPAIGN_UI.primary} onPress={openCreate} />
    </View>

    {notice ? <Notice success>{notice}</Notice> : null}
    {error && !editing ? <Notice error>{error}</Notice> : null}
    {source === 'demo'
      ? <Notice>Estás viendo pop-ups de demostración. Aplica la migración del Módulo 4 para leer y escribir en Supabase.</Notice>
      : source === 'local'
        ? <Notice>Los cambios se guardan en este dispositivo. Para publicarlos al instante en Supabase, inicia sesión con una cuenta administrativa real y aplica la migración del Módulo 4.</Notice>
        : <Notice success>Conectado a Supabase: los pop-ups activos se publican en los dispositivos de su público objetivo (ciudadanos, conductores o ambos).</Notice>}

    <View style={styles.stats}>
      <Stat value={counts.actividad} label="pop-ups activos" icon="🟢" />
      <Stat value={counts.programadas} label="programados" icon="🗓️" />
      <Stat value={counts.vencidas + counts.desactivadas} label="vencidos o pausados" icon="⏸️" />
    </View>

    <SectionTitle action={<Badge tone="gray">{visible.length} pop-up(s)</Badge>}>Pop-ups creados</SectionTitle>
    <Chips values={FILTERS.map((item) => item.label)} value={FILTERS.find((item) => item.id === filter)?.label ?? 'Todas'}
      onChange={(label) => setFilter(FILTERS.find((item) => item.label === label)?.id ?? 'todas')} />

    <View style={styles.audienceFilter}>
      <Text type="smallBold" style={styles.formLabel}>Público objetivo</Text>
      <Chips values={AUDIENCE_FILTERS.map((item) => item.label)}
        value={AUDIENCE_FILTERS.find((item) => item.id === audienceFilter)?.label ?? 'Todos'}
        onChange={(label) => setAudienceFilter(AUDIENCE_FILTERS.find((item) => item.label === label)?.id ?? 'todas')} />
    </View>

    {loading ? <ActivityIndicator color={CAMPAIGN_UI.primary} /> : visible.length ? visible.map((campaign) => {
      const type = campaignTypeMeta(campaign.type);
      const status = campaignStatus(campaign);
      const statusMeta = campaignStatusMeta(status);
      return <Card key={campaign.id} style={styles.campaignCard}>
        <View style={styles.cardHead}>
          <View style={[styles.typeIcon, { backgroundColor: type.tint }]}>
            <Text style={styles.typeEmoji}>{type.icon}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={styles.badges}>
              <Badge tone={type.tone}>{type.label}</Badge>
              <Badge tone="gray">👥 {campaignAudienceMeta(campaign.audience).short}</Badge>
              <Badge tone={statusMeta.tone} dot={status === 'activa'}>{statusMeta.label}</Badge>
            </View>
            <Text style={styles.cardTitle} numberOfLines={2}>{campaign.title}</Text>
          </View>
          {campaign.imageUrl ? <Image source={{ uri: campaign.imageUrl }} style={styles.thumbnail}
            accessibilityLabel="Banner de la campaña" resizeMode="cover" /> : null}
        </View>

        <Text style={styles.cardContent} numberOfLines={3}>{campaign.content}</Text>

        <View style={styles.metaBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🗓️</Text>
            <Text style={styles.metaText}>{campaignDateRange(campaign)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🔔</Text>
            <Text style={styles.metaText}>{frequencyLabel(campaign.frequency, campaign.intervalMinutes)}</Text>
          </View>
          {campaign.ctaLabel ? <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>🔗</Text>
            <Text style={styles.metaText} numberOfLines={1}>
              {campaign.ctaLabel}{campaign.ctaUrl ? ` · ${campaign.ctaUrl}` : ' · botón de cierre'}
            </Text>
          </View> : null}
          {campaign.pdfUrl ? <View style={styles.metaRow}>
            <Text style={styles.metaIcon}>📄</Text>
            <Text style={styles.metaText} numberOfLines={1}>
              PDF adjunto{campaign.pdfName ? ` · ${campaign.pdfName}` : ''}
            </Text>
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
          <Text type="small" style={{ flex: 1 }}>¿Eliminar este pop-up? Dejará de mostrarse a su público objetivo.</Text>
          <AppButton compact variant="danger" title="Sí, eliminar" loading={deleting === campaign.id}
            onPress={() => void remove(campaign.id)} />
          <AppButton compact variant="secondary" title="Cancelar" disabled={deleting === campaign.id}
            onPress={() => setConfirmId(null)} />
        </View> : null}
      </Card>;
    }) : <EmptyState icon="📣" title="Sin pop-ups en esta vista"
      description="Crea un nuevo pop-up o cambia el filtro para revisar los existentes." />}

    <Modal visible={editing} animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => { if (!saving) setEditing(false); }}>
      <SafeAreaView style={styles.modalScreen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.modalHead}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Badge tone="green" dot>Módulo 4</Badge>
              <Text type="title">{draft.id ? 'Editar pop-up' : 'Nuevo pop-up'}</Text>
              <Text type="small" themeColor="textSecondary">
                Define el mensaje, a quién se dirige (ciudadanos, conductores o ambos), su vigencia y la frecuencia con la que verán el pop-up.
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar formulario" disabled={saving}
              onPress={() => setEditing(false)} style={styles.closeButton}>
              <Text style={styles.closeIcon}>✕</Text>
            </Pressable>
          </View>

          {error ? <Notice error>{error}</Notice> : null}

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Título del mensaje</Text>
            <Field icon="✏️" placeholder="Ej. Nueva ruta de segregación en tu zona" maxLength={160}
              value={draft.title} onChangeText={(title) => patch({ title })} editable={!saving} />
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Contenido / descripción breve</Text>
            <Field multiline icon="📝" placeholder="Escribe el mensaje que verá el ciudadano…" maxLength={1200}
              value={draft.content} onChangeText={(content) => patch({ content })} editable={!saving} />
            <Text type="small" style={styles.hint}>Máximo 1200 caracteres. Usa un lenguaje claro y cercano.</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Tipo de campaña</Text>
            <Chips values={CAMPAIGN_TYPES.map((item) => item.label)} value={selectedType.label}
              onChange={(label) => {
                const match = CAMPAIGN_TYPES.find((item) => item.label === label);
                if (match) patch({ type: match.id });
              }} />
            <Text type="small" style={styles.hint}>{selectedType.detail}</Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Dirigido a</Text>
            <Chips values={CAMPAIGN_AUDIENCES.map((item) => item.label)} value={selectedAudience.label}
              onChange={(label) => {
                const match = CAMPAIGN_AUDIENCES.find((item) => item.label === label);
                if (match) patch({ audience: match.id });
              }} />
            <Text type="small" style={styles.hint}>{selectedAudience.hint}</Text>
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
            <Text type="smallBold" style={styles.formLabel}>Documento PDF adjunto (opcional)</Text>
            {draft.pdfUrl ? <View style={styles.pdfPreview}>
              <Text style={styles.pdfIcon}>📄</Text>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.pdfName} numberOfLines={1}>{draft.pdfName || 'documento.pdf'}</Text>
                <Text type="small" style={{ color: CAMPAIGN_UI.muted }}>
                  {localPdf ? 'PDF seleccionado. Se subirá al guardar el pop-up.' : 'PDF publicado en Supabase.'}
                </Text>
              </View>
            </View> : <View style={styles.pdfEmpty}>
              <Text style={styles.previewIcon}>📄</Text>
              <Text type="small" style={{ color: CAMPAIGN_UI.muted }}>Sin PDF adjunto</Text>
            </View>}
            <View style={styles.imageActions}>
              <AppButton compact variant="secondary"
                title={pickingPdf ? 'Abriendo archivos…' : draft.pdfUrl ? 'Cambiar PDF' : 'Subir PDF'}
                loading={pickingPdf} disabled={saving} onPress={() => void pickPdf()} />
              {draft.pdfUrl ? <AppButton compact variant="secondary" title="Quitar PDF"
                disabled={saving || pickingPdf} onPress={() => patch({ pdfUrl: null, pdfName: '' })} /> : null}
            </View>
            <Text type="small" style={styles.hint}>
              PDF de hasta 10 MB. En la app del ciudadano el pop-up mostrará los botones “Ver PDF” y “Descargar PDF”.
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Frecuencia de aparición</Text>
            <Chips values={CAMPAIGN_FREQUENCIES.map((item) => item.label)} value={selectedFrequency.label}
              onChange={(label) => {
                const match = CAMPAIGN_FREQUENCIES.find((item) => item.label === label);
                if (match) patch({ frequency: match.id });
              }} />
            <Text type="small" style={styles.hint}>{selectedFrequency.hint}</Text>
            {draft.frequency === 'intervalo' ? <>
              <Field label="Mostrar cada (minutos)" icon="⏱️" keyboardType="number-pad" maxLength={5}
                placeholder={`${CAMPAIGN_INTERVAL_DEFAULT}`}
                value={draft.intervalMinutes ? String(draft.intervalMinutes) : ''}
                onChangeText={(value) => patch({ intervalMinutes: Number(value.replace(/\D/g, '')) })}
                editable={!saving} />
              <Chips values={INTERVAL_SHORTCUTS.map((item) => item.label)}
                value={INTERVAL_SHORTCUTS.find((item) => item.minutes === draft.intervalMinutes)?.label ?? ''}
                onChange={(label) => {
                  const match = INTERVAL_SHORTCUTS.find((item) => item.label === label);
                  if (match) patch({ intervalMinutes: match.minutes });
                }} />
              <Text type="small" style={styles.hint}>
                Entre {CAMPAIGN_INTERVAL_MIN} y {CAMPAIGN_INTERVAL_MAX} minutos. Se mostrará cada{' '}
                {formatInterval(draft.intervalMinutes)} por ciudadano mientras la campaña esté vigente.
              </Text>
            </> : null}
            <Text type="small" style={styles.hint}>
              Resumen: {frequencyLabel(draft.frequency, draft.intervalMinutes)}.
            </Text>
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
            <Text type="smallBold" style={styles.formLabel}>Botón de acción (opcional)</Text>
            <Field label="Texto del botón" icon="🔘" placeholder='Ej. Ver más' maxLength={60}
              value={draft.ctaLabel} onChangeText={(ctaLabel) => patch({ ctaLabel })} editable={!saving} />
            <Field label="Enlace del botón" icon="↗" placeholder="https://… o /schedule"
              autoCapitalize="none" autoCorrect={false} value={draft.ctaUrl}
              onChangeText={(ctaUrl) => patch({ ctaUrl })} editable={!saving} />
            <Text type="small" style={styles.hint}>
              Si no agregas botón, el pop-up mostrará “Entendido”. Puedes usar solo el texto para un botón de cierre; los enlaces internos deben empezar con “/”.
            </Text>
          </View>

          <View style={styles.formGroup}>
            <Text type="smallBold" style={styles.formLabel}>Estado de la campaña</Text>
            <Chips values={['Activa', 'Inactiva']} value={draft.active ? 'Activa' : 'Inactiva'}
              onChange={(value) => patch({ active: value === 'Activa' })} />
          </View>
        </ScrollView>

        <View style={styles.modalFooter}>
          <AppButton color={CAMPAIGN_UI.primary} title={saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Crear pop-up'}
            loading={saving} disabled={picking || pickingPdf} onPress={() => void submit()} />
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
  audienceFilter: { gap: 8 },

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
  pdfPreview: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: CAMPAIGN_UI.border, backgroundColor: CAMPAIGN_UI.surface,
  },
  pdfIcon: { fontSize: 22, lineHeight: 28 },
  pdfName: { color: CAMPAIGN_UI.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  pdfEmpty: {
    borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: CAMPAIGN_UI.border,
    backgroundColor: CAMPAIGN_UI.surface, paddingVertical: 16, alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateField: { flex: 1, minWidth: 0 },
  modalFooter: {
    padding: 16, paddingTop: 10, gap: 8, borderTopWidth: 1,
    borderTopColor: CAMPAIGN_UI.border, backgroundColor: CAMPAIGN_UI.surface,
  },
});

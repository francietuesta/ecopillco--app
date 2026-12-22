import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { cardShadow } from '@/constants/theme';
import { PdfFrame } from '@/components/ui/pdf-frame';
import { RemoteImage } from '@/components/ui/remote-image';
import { campaignPdfFileName, downloadCampaignPdf, previewCampaignPdf } from '@/lib/campaign-pdf';
import { isRemoteImage } from '@/lib/remote-image';
import {
  CAMPAIGN_UI, campaignTypeMeta,
  listCampaignsForUser, loadCampaigns, markCampaignShown, resetCampaignSession,
  type Campaign,
} from '@/lib/campaigns';
import { playNotificationSound, prewarmNotificationSound } from '@/lib/notification-sound';

/**
 * Popup of Module 4 for citizens and drivers. It loads the campaigns and queues
 * every campaign that is live, targeted to the role and due according to the
 * configured frequency. All of them are shown one after another, so a new
 * campaign does not hide the previous one. Advertising failures never block
 * the app.
 *
 * Campaigns set to "every app start" are shown again when the app comes back
 * from the background, matching what the administrator configured.
 */
export function CampaignPopup({ userId, role = 'ciudadano' }: {
  userId: string;
  role?: 'ciudadano' | 'conductor';
}) {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState<Campaign[]>([]);
  const [total, setTotal] = useState(0);
  const [check, setCheck] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [pdfViewerOpen, setPdfViewerOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<'view' | 'download' | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [pdfNote, setPdfNote] = useState('');
  const queueRef = useRef<Campaign[]>([]);
  useEffect(() => { queueRef.current = queue; }, [queue]);

  // Precalienta el motor de audio nativo antes de que aparezca el primer pop-up:
  // la primera reproducción inicializa el reproductor y, si ocurre justo al
  // tocar el primer botón, hace que el pop-up se sienta lento en la primera
  // entrada. Se lanza un instante después del montaje para no competir con él.
  useEffect(() => {
    const timer = setTimeout(() => prewarmNotificationSound(), 400);
    return () => clearTimeout(timer);
  }, []);

  // Secuencia de carga: evita que una carga lenta (por ejemplo al volver a la
  // app) pise el resultado de una carga más reciente y desordene la cola.
  const loadSeq = useRef(0);

  useEffect(() => {
    let active = true;
    const seq = ++loadSeq.current;
    // En el arranque en frío (primera apertura tras instalar o actualizar) esta
    // carga compite con la restauración de sesión, el mapa y el audio. Se difiere
    // un instante para que el pop-up no se congele ni tarde en reaccionar: en la
    // web el retardo es imperceptible y en el celular deja respirar al arranque.
    const timer = setTimeout(() => {
      if (!active || seq !== loadSeq.current) return;
      void (async () => {
        try {
          const { campaigns } = await loadCampaigns();
          const due = await listCampaignsForUser(userId, campaigns, role);
          if (!active || seq !== loadSeq.current) return;
          if (!due.length) {
            setQueue([]);
            setTotal(0);
            return;
          }
          setPdfViewerOpen(false);
          setPdfBusy(null);
          setPdfError('');
          setPdfNote('');
          setTotal(due.length);
          setQueue(due);
        } catch {
          // Publicidad no crítica: si falla, la app sigue funcionando.
        }
      })();
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [userId, role, check]);

  // Marca y suena cada pop-up justo cuando se muestra, no antes.
  const campaign = queue[0] ?? null;
  useEffect(() => {
    if (!campaign) return;
    void markCampaignShown(userId, campaign);
    // Cada pop-up visible reproduce el chime de aviso de la app.
    playNotificationSound();
  }, [campaign, userId]);

  // Cada regreso a la app inicia una sesión nueva para los avisos de tipo
  // "cada vez que abre la app". Si todavía hay pop-ups en pantalla o en cola,
  // no se reinicia nada: se continúa en el mismo orden sin repetirlos.
  //
  // Solo se considera un "regreso" real pasar por el estado `background`. En
  // iOS, abrir el centro de notificaciones o de control emite `active` →
  // `inactive` → `active`; si tratáramos `inactive` como salida de la app, los
  // pop-ups `apertura` reaparecerían sin que el usuario hubiera salido.
  useEffect(() => {
    let wentToBackground = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') { wentToBackground = true; return; }
      if (state !== 'active' || !wentToBackground) return;
      wentToBackground = false;
      if (queueRef.current.length > 0) return;
      resetCampaignSession();
      setCheck((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  const position = total - queue.length + 1;
  /** Enlace del botón que se abrirá después de ver el último aviso de la cola. */
  const pendingUrl = useRef<string | null>(null);

  const go = (url: string) => {
    if (url.startsWith('/')) { router.push(url as Href); return; }
    void Linking.openURL(url).catch(() => undefined);
  };

  /** Limpia el estado del PDF cuando el pop-up visible cambia. */
  const resetPdf = () => {
    setPdfViewerOpen(false);
    setPdfBusy(null);
    setPdfError('');
    setPdfNote('');
  };

  /** Descarta el pop-up actual y abre el siguiente de la cola. */
  const close = () => {
    setViewerOpen(false);
    resetPdf();
    const next = queue.slice(1);
    setQueue(next);
    const url = pendingUrl.current;
    if (next.length || !url) return;
    pendingUrl.current = null;
    go(url);
  };

  const openAction = () => {
    setViewerOpen(false);
    resetPdf();
    const url = campaign?.ctaUrl.trim() || '';
    if (!url) { close(); return; }
    const next = queue.slice(1);
    if (next.length) {
      // Primero se muestran los avisos restantes; el enlace se abre al final.
      pendingUrl.current = url;
      setQueue(next);
      return;
    }
    setQueue([]);
    go(url);
  };

  const openPdf = async () => {
    if (!campaign?.pdfUrl || pdfBusy) return;
    setPdfError('');
    setPdfNote('');
    if (Platform.OS === 'web') {
      setPdfViewerOpen(true);
      return;
    }
    setPdfBusy('view');
    try {
      await previewCampaignPdf(campaign.pdfUrl, campaign.pdfName);
    } catch {
      setPdfError('No pudimos abrir el PDF. Inténtalo otra vez.');
    } finally {
      setPdfBusy(null);
    }
  };

  const savePdf = async () => {
    if (!campaign?.pdfUrl || pdfBusy) return;
    setPdfError('');
    setPdfNote('');
    setPdfBusy('download');
    try {
      const result = await downloadCampaignPdf(campaign.pdfUrl, campaign.pdfName);
      if (result === 'saved') setPdfNote('PDF descargado correctamente.');
      else if (result === 'opened') setPdfNote('Abrimos la descarga del PDF en tu navegador.');
    } catch {
      setPdfError('No pudimos descargar el PDF. Inténtalo otra vez.');
    } finally {
      setPdfBusy(null);
    }
  };

  if (!campaign) {
    // Mantiene el Modal montado (invisible) desde el arranque. Así la primera
    // apertura no tiene que crear la superficie nativa del diálogo en Android,
    // que es lo que hacía que el primer pop-up tardara en reaccionar.
    return <Modal visible={false} transparent animationType="fade" onRequestClose={() => {}} />;
  }
  const meta = campaignTypeMeta(campaign.type);
  const hasLink = !!campaign.ctaUrl.trim();
  const actionLabel = campaign.ctaLabel.trim()
    || (hasLink ? 'Ver más' : total > position ? 'Siguiente aviso' : 'Entendido');

  return <Modal visible transparent animationType="fade"
    onRequestClose={() => {
      if (pdfViewerOpen) setPdfViewerOpen(false);
      else if (viewerOpen) setViewerOpen(false);
      else close();
    }}>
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

          {isRemoteImage(campaign.imageUrl)
            ? <Pressable accessibilityRole="button" accessibilityLabel="Ver imagen completa"
              onPress={() => setViewerOpen(true)}
              style={({ pressed }) => [styles.bannerButton, pressed && styles.pressed]}>
              <RemoteImage uri={campaign.imageUrl} style={styles.banner}
                accessibilityLabel="Imagen de la campaña" />
              <View pointerEvents="none" style={styles.zoomHint}>
                <Text style={styles.zoomHintText}>🔍 Ver completa</Text>
              </View>
            </Pressable>
            : null}

          <View style={styles.body}>
            <Text style={styles.title}>{campaign.title}</Text>
            <Text style={styles.content}>{campaign.content}</Text>

            {campaign.pdfUrl ? <View style={styles.pdfCard}>
              <View style={styles.pdfActions}>
                <View style={styles.pdfAction}>
                  <AppButton compact color={CAMPAIGN_UI.primary} icon="👁️" title="Ver PDF"
                    loading={pdfBusy === 'view'} disabled={!!pdfBusy} onPress={() => void openPdf()} />
                </View>
                <View style={styles.pdfAction}>
                  <AppButton compact variant="secondary" icon="⬇️" title="Descargar PDF"
                    loading={pdfBusy === 'download'} disabled={!!pdfBusy} onPress={() => void savePdf()} />
                </View>
              </View>
              {pdfError ? <Text style={styles.pdfError}>{pdfError}</Text> : null}
              {pdfNote ? <Text style={styles.pdfNote}>{pdfNote}</Text> : null}
            </View> : null}

            <View style={styles.actions}>
              <AppButton color={CAMPAIGN_UI.primary} title={actionLabel}
                icon={hasLink ? '→' : undefined}
                onPress={() => { if (hasLink) void openAction(); else close(); }} />
              {hasLink ? <AppButton variant="secondary" title="Cerrar" onPress={close} /> : null}
            </View>

            <Text style={styles.footnote}>
              {total > 1 ? `Aviso ${position} de ${total} · ` : ''}EcoPillco · Pillco Marca
            </Text>
          </View>
        </View>
      </ScrollView>

      {viewerOpen && isRemoteImage(campaign.imageUrl) ? <View style={styles.viewer}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar imagen ampliada"
          style={StyleSheet.absoluteFill} onPress={() => setViewerOpen(false)} />
        <View pointerEvents="none" style={styles.viewerImage}>
          <RemoteImage uri={campaign.imageUrl} style={styles.viewerImage} resizeMode="contain"
            accessibilityLabel="Imagen completa de la campaña" />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar imagen ampliada" hitSlop={8}
          onPress={() => setViewerOpen(false)} style={({ pressed }) => [styles.viewerClose, pressed && styles.pressed]}>
          <Text style={styles.viewerCloseText}>✕</Text>
        </Pressable>
      </View> : null}

      {pdfViewerOpen && campaign.pdfUrl ? <View style={styles.pdfViewer}>
        <View style={[styles.pdfViewerHead, { paddingTop: insets.top + 10 }]}>
          <Text style={styles.pdfViewerTitle} numberOfLines={1}>
            📄 {campaignPdfFileName(campaign.pdfName, campaign.pdfUrl)}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar PDF" hitSlop={8}
            onPress={() => setPdfViewerOpen(false)} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
        <View style={styles.pdfViewerBody}>
          <PdfFrame url={campaign.pdfUrl} title={campaign.title} />
        </View>
      </View> : null}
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
  bannerButton: { width: '100%' },
  banner: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#E6EBF3' },
  zoomHint: {
    position: 'absolute', right: 10, bottom: 10, backgroundColor: 'rgba(15,33,55,0.78)',
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
  },
  zoomHintText: { color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: '800' },
  viewer: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 30,
    backgroundColor: 'rgba(6,10,20,0.96)', alignItems: 'center', justifyContent: 'center', padding: 12,
  },
  viewerImage: { width: '100%', height: '100%' },
  viewerClose: {
    position: 'absolute', top: 18, right: 18, width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center', justifyContent: 'center',
  },
  viewerCloseText: { color: '#FFFFFF', fontSize: 18, lineHeight: 24, fontWeight: '800' },
  body: { padding: 18, paddingTop: 14, gap: 12 },
  title: { color: CAMPAIGN_UI.ink, fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5 },
  content: { color: '#334155', fontSize: 14.5, lineHeight: 21 },
  pdfCard: {
    backgroundColor: CAMPAIGN_UI.background, borderRadius: 14, borderWidth: 1,
    borderColor: CAMPAIGN_UI.border, padding: 12, gap: 10,
  },
  pdfActions: { flexDirection: 'row', gap: 8 },
  pdfAction: { flex: 1, minWidth: 0 },
  pdfError: { color: CAMPAIGN_UI.danger, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  pdfNote: { color: CAMPAIGN_UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '700' },

  pdfViewer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 40, backgroundColor: '#FFFFFF' },
  pdfViewerHead: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: CAMPAIGN_UI.border, backgroundColor: CAMPAIGN_UI.surface,
  },
  pdfViewerTitle: { flex: 1, minWidth: 0, color: CAMPAIGN_UI.ink, fontSize: 14, lineHeight: 20, fontWeight: '800' },
  pdfViewerBody: { flex: 1, backgroundColor: '#FFFFFF' },

  actions: { gap: 8, marginTop: 2 },
  footnote: { color: '#94A3B8', fontSize: 10.5, lineHeight: 15, textAlign: 'center', fontWeight: '600' },
  pressed: { opacity: 0.75 },
});

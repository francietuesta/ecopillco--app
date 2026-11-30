import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useRemoteData } from '@/hooks/use-remote-data';
import { useSession } from '@/lib/session';
import { ThemedText as Text } from '@/components/themed-text';
import { UI } from '@/constants/theme';
import { AlertComposer } from '@/components/ui/alert-composer';
import {
  AppButton, AppScreen, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle,
} from '@/components/ui/app-ui';
import type { TextStyle } from 'react-native';
import type { Report } from '@/lib/models';

const WASTE_TYPES = ['bolsa-domiciliario', 'montículo-grande', 'escombros-desmonte', 'residuos-mixteados'];

/**
 * Alerta Ciudadana · el vecino completa el punto crítico de un reporte que ya
 * creó en "Mi domicilio y reportes". La ubicación y la descripción viven en el
 * reporte; aquí solo se agregan volumen, tipo de desecho y foto.
 */
export default function AlertResiduosScreen() {
  const { profile } = useSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [volume, setVolume] = useState('');
  const [wasteType, setWasteType] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mode, setMode] = useState<'report' | 'help'>('report');

  const profileId = profile?.id;

  const loadReports = useCallback(async (): Promise<Report[]> => {
    if (!profileId) return [];
    const { data, error: loadError } = await supabase
      .from('reportes')
      .select('*')
      .eq('usuario_id', profileId)
      .order('created_at', { ascending: false });
    if (loadError) throw loadError;
    return (data || []) as Report[];
  }, [profileId]);

  const { data: alerts, loading, error: loadError, refresh: reload } = useRemoteData(loadReports, [] as Report[]);

  const selected = alerts.find((report) => String(report.id) === selectedId) ?? null;

  const startCompletion = (report: Report) => {
    if ((report.estado ?? 'pendiente') !== 'pendiente') {
      setError('Ese reporte ya fue revisado por el equipo de limpieza y no se puede modificar.');
      return;
    }
    setSelectedId(String(report.id));
    setVolume(report.volumen || '');
    setWasteType(report.tipo_desecho || '');
    setImageUri(null);
    setError('');
    setSuccess('');
  };

  const cancelCompletion = () => {
    setSelectedId(null);
    setVolume('');
    setWasteType('');
    setImageUri(null);
    setError('');
  };

  const pickImage = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError('Permite el acceso a la cámara para tomar la foto.');
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) { setImageUri(result.assets[0].uri); setError(''); }
        return;
      }

      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError('Permite el acceso a tus fotos para adjuntar la evidencia.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
      });
      if (!result.canceled && result.assets?.[0]) { setImageUri(result.assets[0].uri); setError(''); }
    } catch {
      setError(source === 'camera' ? 'No pudimos abrir la cámara.' : 'No pudimos abrir la galería.');
    }
  };

  const submit = async () => {
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    if (!selected) { setError('Selecciona uno de tus reportes para completar el punto crítico.'); return; }
    if (!wasteType) { setError('Selecciona el tipo de desecho acumulado.'); return; }
    if (!volume.trim()) { setError('Ingresa el volumen estimado del punto crítico.'); return; }

    setSubmitting(true); setError(''); setSuccess('');
    try {
      let photoUrl = selected.foto_url || null;
      if (imageUri) {
        const response = await fetch(imageUri);
        const blob = await response.blob();
        const mime = blob.type || 'image/jpeg';
        const filePath = uploadFilePath(profile.id, mime);
        const { error: uploadError } = await supabase.storage
          .from('reportes')
          .upload(filePath, blob, { contentType: mime, upsert: false });
        if (uploadError) throw uploadError;
        photoUrl = supabase.storage.from('reportes').getPublicUrl(filePath).data.publicUrl;
      }

      // Se actualiza el reporte ya creado, no se crea otro.
      const { error: updateError } = await supabase
        .from('reportes')
        .update({
          volumen: volume.trim(),
          tipo_desecho: wasteType,
          ...(photoUrl ? { foto_url: photoUrl } : {}),
        })
        .eq('id', selected.id)
        .eq('usuario_id', profile.id);
      if (updateError) throw updateError;

      setSuccess('Punto crítico guardado en tu reporte. El equipo de limpieza ya puede verlo.');
      setSelectedId(null);
      setVolume('');
      setWasteType('');
      setImageUri(null);
      void reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el punto crítico. Inténtalo otra vez.');
    } finally {
      setSubmitting(false);
    }
  };

  return <AppScreen title="Alerta Ciudadana" subtitle="Reportes y ayuda · Pillcomarca">
    <Card style={styles.choiceCard}>
      <View style={{ gap: 3 }}>
        <Text type="subtitle">¿Qué quieres hacer?</Text>
        <Text type="small" themeColor="textSecondary">
          Completa el punto crítico de un reporte que ya hiciste, o consulta el centro de ayuda.
        </Text>
      </View>
      <View style={styles.choiceRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mode === 'report' }}
          onPress={() => setMode('report')}
          style={[styles.choice, mode === 'report' && styles.choiceActive]}
        >
          <View style={[styles.choiceIcon, mode === 'report' && styles.choiceIconActive]}>
            <Text style={styles.choiceEmoji}>🚨</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text type="smallBold" style={mode === 'report' ? styles.choiceLabelActive : styles.choiceLabel}>
              Completar alerta
            </Text>
            <Text type="small" themeColor="textSecondary" style={styles.choiceHint}>
              Punto crítico de un reporte existente
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: mode === 'help' }}
          onPress={() => setMode('help')}
          style={[styles.choice, mode === 'help' && styles.choiceActive]}
        >
          <View style={[styles.choiceIcon, mode === 'help' && styles.choiceIconActive]}>
            <Text style={styles.choiceEmoji}>💡</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text type="smallBold" style={mode === 'help' ? styles.choiceLabelActive : styles.choiceLabel}>
              Centro de ayuda
            </Text>
            <Text type="small" themeColor="textSecondary" style={styles.choiceHint}>
              Guías, cronograma y solicitudes
            </Text>
          </View>
        </Pressable>
      </View>
    </Card>

    {mode === 'report' ? <>
      {success ? <Notice success>{success}</Notice> : null}
      {error ? <Notice error>{error}</Notice> : null}

      <AlertComposer onCreated={() => void reload()} />

      {selected ? <Card style={styles.formCard}>
        <View style={styles.sectionHeader}>
          <Text type="subtitle">Punto crítico del reporte</Text>
        </View>

        <View style={styles.reportSummary}>
          <Text type="smallBold">{selected.descripcion}</Text>
          <Text type="small" themeColor="textSecondary">📍 {coordinateLabel(selected)}</Text>
          <View style={styles.statusRow}>
            <Text type="smallBold" style={statusStyle(selected.estado ?? '')}>{estadoLabel(selected.estado ?? '')}</Text>
            <Text type="small" themeColor="textSecondary">{formatDate(selected.created_at)}</Text>
          </View>
        </View>

        <Text type="small" themeColor="textSecondary">
          La ubicación y la descripción ya están guardadas en tu reporte. Solo completa el detalle del punto crítico.
        </Text>

        <View style={styles.chipsContainer}>
          <Chips values={WASTE_TYPES} value={wasteType} onChange={setWasteType} />
        </View>

        <Field
          label="Volumen estimado"
          placeholder="Ej. 3 bolsas, montículo mediano, etc."
          value={volume}
          onChangeText={setVolume}
          editable={!submitting}
        />

        <View style={styles.imageWrapper}>
          <Text type="small" themeColor="textSecondary" style={styles.photoHint}>
            Adjunta o cambia la foto del punto crítico. Es opcional.
          </Text>
          {imageUri ? <View style={styles.previewContainer}>
            <Image source={{ uri: imageUri }} style={styles.imagePreview} />
            <Pressable onPress={() => setImageUri(null)} style={styles.removePreview}>
              <Text style={styles.removeText}>Quitar imagen</Text>
            </Pressable>
          </View> : selected.foto_url ? <Text type="small" themeColor="textSecondary">📸 Este reporte ya tiene una foto adjunta.</Text> : null}
          <View style={styles.photoButtons}>
            <AppButton icon="📷" title={imageUri ? 'Cambiar foto' : 'Tomar foto'} variant="secondary"
              disabled={submitting} onPress={() => void pickImage('camera')} />
            <AppButton icon="🖼️" title={imageUri ? 'Elegir otra' : 'Elegir de galería'} variant="outline"
              disabled={submitting} onPress={() => void pickImage('library')} />
          </View>
        </View>

        <AppButton icon="✓" title="Guardar punto crítico" loading={submitting}
          disabled={!wasteType || !volume.trim()} onPress={() => void submit()} color="#F28A1E" />
        <AppButton title="Cancelar" variant="secondary" disabled={submitting} onPress={cancelCompletion} />
      </Card> : <>
        <SectionTitle action={<Badge tone="gray">{alerts.length}</Badge>}>Mis reportes</SectionTitle>
        {loadError ? <Notice error>No pudimos cargar tus reportes. Inténtalo de nuevo.</Notice> : null}
        <Notice>
          El punto crítico se completa sobre un reporte ya creado. Si todavía no tienes uno, créalo primero en
          «Mi domicilio y reportes».
        </Notice>

        {loading ? <ActivityIndicator color={UI.primary} /> : alerts.length ? alerts.map((report) => <Card key={String(report.id)} style={styles.alertCard}>
          <View style={styles.alertTop}>
            <Text type="smallBold" style={statusStyle(report.estado ?? '')}>{estadoLabel(report.estado ?? '')}</Text>
            <Text type="small" themeColor="textSecondary">{formatDate(report.created_at)}</Text>
          </View>
          <Text type="smallBold">{report.descripcion}</Text>
          <Text type="small" themeColor="textSecondary">📍 {coordinateLabel(report)}</Text>
          <Text type="small" themeColor="textSecondary">
            {report.tipo_desecho ? `Tipo: ${report.tipo_desecho}` : 'Punto crítico sin completar'}
            {report.volumen ? ` · ${report.volumen}` : ''}
          </Text>
          <AppButton compact
            icon={report.volumen || report.tipo_desecho ? '✏️' : '🚨'}
            title={report.volumen || report.tipo_desecho ? 'Editar punto crítico' : 'Completar punto crítico'}
            disabled={(report.estado ?? 'pendiente') !== 'pendiente'}
            onPress={() => startCompletion(report)} />
          {(report.estado ?? 'pendiente') !== 'pendiente' ? <Text type="small" themeColor="textSecondary">
            Este reporte ya fue revisado por el equipo de limpieza.
          </Text> : null}
        </Card>) : <EmptyState title="Sin reportes todavía"
          description="Primero crea un reporte en «Mi domicilio y reportes»; luego vuelve aquí para completar el punto crítico."
          icon="📝" />}

        <AppButton icon="＋" title="Crear un reporte nuevo" variant="secondary"
          onPress={() => router.push('/citizen-map')} />
      </>}
    </> : null}

    {mode === 'help' ? <Card style={styles.helpCard}>
      <View style={styles.helpHead}>
        <View style={styles.helpIcon}><Text style={styles.helpEmoji}>💡</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text type="subtitle">Centro de ayuda</Text>
          <Text type="small" themeColor="textSecondary">
            Guías para separar residuos, revisar tu cronograma o escribirle al equipo de limpieza.
          </Text>
        </View>
      </View>
      <View style={styles.helpTopics}>
        <Text type="small" themeColor="textSecondary">• Cómo separar residuos aprovechables</Text>
        <Text type="small" themeColor="textSecondary">• Revisar el cronograma distrital</Text>
        <Text type="small" themeColor="textSecondary">• Enviar una solicitud al municipio</Text>
      </View>
      <AppButton icon="💡" title="Abrir centro de ayuda" onPress={() => router.push('/help-tutorials')} />
      <AppButton icon="🚨" variant="secondary" title="Volver a la alerta" onPress={() => setMode('report')} />
    </Card> : null}
  </AppScreen>;
}

/** Nombre único para la foto del punto crítico. */
function uploadFilePath(userId: string, mime: string): string {
  const extension = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  return `alertas-${userId}-${Date.now()}.${extension}`;
}

function coordinateLabel(report: Report): string {
  const lat = Number(report.lat);
  const lng = Number(report.lng);
  return Number.isFinite(lat) && Number.isFinite(lng)
    ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
    : 'Sin coordenadas registradas';
}

function formatDate(value?: string): string {
  if (!value) return 'Sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

const statusStyle = (estado: string): TextStyle => {
  const colors: Record<string, string> = {
    pendiente: '#F28A1E',
    validado: '#0F62D6',
    en_atencion: '#1E40AF',
    atendido: '#0E7490',
  };
  return { backgroundColor: colors[estado] || '#64748B', color: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, fontSize: 11, fontWeight: '700' } as TextStyle;
};

const estadoLabel = (estado: string) => {
  const labels: Record<string, string> = {
    pendiente: 'Pendiente',
    validado: 'Validado',
    en_atencion: 'En atención',
    atendido: 'Atendido',
  };
  return labels[estado] || estado;
};

const styles = StyleSheet.create({
  choiceCard: { padding: 12, gap: 12 },
  choiceRow: { gap: 8 },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12,
    borderRadius: 16, borderWidth: 1, borderColor: UI.border, backgroundColor: UI.input,
  },
  choiceActive: { borderColor: UI.primary, backgroundColor: UI.tint, borderWidth: 2 },
  choiceIcon: {
    width: 42, height: 42, borderRadius: 13, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border,
  },
  choiceIconActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  choiceEmoji: { fontSize: 20, lineHeight: 26 },
  choiceLabel: { color: UI.ink },
  choiceLabelActive: { color: UI.primaryDark },
  choiceHint: { lineHeight: 17 },
  helpCard: { backgroundColor: UI.tint, borderColor: UI.tintStrong, padding: 12, gap: 10 },
  helpHead: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  helpIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  helpEmoji: { fontSize: 22, lineHeight: 28 },
  helpTopics: { gap: 3, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: UI.border },
  sectionHeader: { padding: 12, borderBottomWidth: 1, borderBottomColor: UI.border },
  formCard: { gap: 10 },
  reportSummary: { gap: 5, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  alertCard: { padding: 12, gap: 8 },
  alertTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  imageWrapper: { gap: 8, paddingTop: 4 },
  photoHint: { lineHeight: 17 },
  photoButtons: { gap: 8 },
  previewContainer: { alignItems: 'center' },
  imagePreview: { width: 150, height: 150, borderRadius: 12, marginBottom: 4 },
  removePreview: { alignSelf: 'flex-end', padding: 4 },
  removeText: { color: UI.danger, fontWeight: '600' },
  chipsContainer: { padding: 2, gap: 8, flexWrap: 'wrap' },
});

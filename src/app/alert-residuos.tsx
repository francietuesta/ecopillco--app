import { useState, useEffect } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View, Platform } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { ThemedText as Text } from '@/components/themed-text';
import { UI } from '@/constants/theme';
import { AppButton, AppScreen, Card, EmptyState, Field, Notice, Chips } from '@/components/ui/app-ui';
import type { TextStyle } from 'react-native';

import type { Report } from '@/lib/models';

export default function AlertResiduosScreen() {
  const { profile } = useSession();
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [description, setDescription] = useState('');
  const [volume, setVolume] = useState<string>('');
  const [wasteType, setWasteType] = useState<string>('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState(false);
  const [alerts, setAlerts] = useState<Report[]>([]);
  const [locating, setLocating] = useState(false);
  // Sección unificada: el vecino elige entre reportar un punto crítico o recibir ayuda.
  const [mode, setMode] = useState<'report' | 'help'>('report');

  // Cargar alertas del usuario al montar
  useEffect(() => {
    if (profile) {
      void loadAlerts();
    }
  }, [profile]);

  async function loadAlerts() {
    if (!profile) return;
    try {
      const { data, error } = await supabase
        .from('reportes')
        .select('*, usuario:usuarios (nombre, rol)')
        .eq('usuario_id', profile.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAlerts(data || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar tus alertas.');
    }
  }

  const locate = async () => {
    setLocating(true); setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError('Permiso de ubicación denegado. Puedes ingresar coordenadas manualmente o permitir el acceso.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLat(position.coords.latitude.toString());
      setLng(position.coords.longitude.toString());
      setSuccess(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.');
    } finally { setLocating(false); }
  };

  const selectWasteType = (type: string) => {
    setWasteType(type);
    // Limpia el volumen si cambian el tipo
    if (!['bolsa-domiciliario', 'escombros'].includes(type)) {
      setVolume('');
    }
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

      // En web el navegador abre su propio selector; no hace falta pedir permiso.
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError('Permite el acceso a tus fotos para adjuntar la evidencia.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'] });
      if (!result.canceled && result.assets?.[0]) { setImageUri(result.assets[0].uri); setError(''); }
    } catch {
      setError(source === 'camera' ? 'No pudimos abrir la cámara.' : 'No pudimos abrir la galería.');
    }
  };

  const submit = async () => {
    if (!profile) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión para enviar la alerta.');
    if (!lat.trim() || !lng.trim()) {
      setError('Selecciona o ingresa tu ubicación actual antes de enviar.'); return;
    }
    if (!description.trim()) {
      setError('Describe el punto crítico de acumulación antes de enviar.'); return;
    }
    if (!wasteType) {
      setError('Selecciona el tipo de desecho acumulado.'); return;
    }
    if (!volume) {
      setError('Ingresa el volumen estimado.'); return;
    }

    setSubmitting(true); setError(''); setSuccess(false);

    try {
      // La foto es opcional: solo se sube si el vecino la adjuntó.
      let photoUrl: string | null = null;
      if (imageUri) {
        // En web la imagen llega como data/blob URI y en móvil como file://.
        // Se convierte a Blob para que el archivo se suba como imagen real.
        const response = await fetch(imageUri);
        const blob = await response.blob();
        const mime = blob.type || 'image/jpeg';
        const extension = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
        const filePath = `alertas-${profile.id}-${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from('reportes')
          .upload(filePath, blob, { contentType: mime, upsert: false });

        if (uploadError) throw uploadError;

        const { data: publicUrl } = supabase.storage
          .from('reportes')
          .getPublicUrl(filePath);
        photoUrl = publicUrl.publicUrl;
      }

      // Guardar reporte en la tabla reportes
      const { error: insertError } = await supabase.from('reportes').insert({
        descripcion: description.trim(),
        lat: Number(lat),
        lng: Number(lng),
        usuario_id: profile.id,
        volumen: volume,
        tipo_desecho: wasteType,
        estado: 'pendiente',
        ...(photoUrl ? { foto_url: photoUrl } : {}),
      });

      if (insertError) throw insertError;

      setSuccess(true);
      setDescription('');
      setVolume('');
      setWasteType('');
      setImageUri(null);
      void loadAlerts();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la alerta. Tus datos están aquí para volver a intentarlo.');
    } finally {
      setSubmitting(false);
    }
  };

  return <AppScreen title="Alerta Ciudadana" subtitle="Reportes y ayuda · Pillcomarca">
    {/* Sección única: el vecino elige qué quiere hacer */}
    <Card style={styles.choiceCard}>
      <View style={{ gap: 3 }}>
        <Text type="subtitle">¿Qué quieres hacer?</Text>
        <Text type="small" themeColor="textSecondary">
          Elige una opción y te mostramos los pasos justo aquí abajo.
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
              Reportar punto crítico
            </Text>
            <Text type="small" themeColor="textSecondary" style={styles.choiceHint}>
              Foto, ubicación y tipo de desecho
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

    {mode === 'report' && <>
    {/* Ubicación */}
    <Card>
      <View style={styles.sectionHeader}>
        <Text type="subtitle">Ubicación del incidente</Text>
      </View>
      <View style={styles.locationContainer}>
        {locating ? (
          <ActivityIndicator size="small" />
        ) : null}
        <View style={styles.locationBox}>
          <Text style={styles.locationIcon}>📍</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text type="smallBold" style={{ flex: 1 }}>
              {lat && lng ? `Coordenadas registradas: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : 'Ubicación no detectada'}
            </Text>
            <Text type="small" themeColor="textSecondary">
              {lat && lng ? `Pillcomarca, Huánuco - Perú` : 'Toca "Usar ubicación actual" para geolocalizar automáticamente'}
            </Text>
          </View>
        </View>
        <AppButton
          icon="📍"
          title={locating ? 'Obteniendo ubicación…' : 'Usar ubicación actual'}
          variant="secondary"
          loading={locating}
          disabled={submitting}
          onPress={() => void locate()}
        />
      </View>
    </Card>

    {/* Fotografía y descripción */}
    <Card>
      <View style={styles.sectionHeader}>
        <Text type="subtitle">Foto de referencia (opcional)</Text>
      </View>
      <View style={styles.imageWrapper}>
        <Text type="small" themeColor="textSecondary" style={styles.photoHint}>
          Adjunta una foto del punto crítico si ayuda a identificarlo. Puedes tomarla en el momento o elegir una de tu galería. No es obligatoria.
        </Text>
        {imageUri ? (
          <View style={styles.previewContainer}>
            <Image source={{ uri: imageUri }} style={styles.imagePreview} />
            <Pressable onPress={() => setImageUri(null)} style={styles.removePreview}>
              <Text style={styles.removeText}>Quitar imagen</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={styles.photoButtons}>
          <AppButton
            icon="📷"
            title={imageUri ? 'Cambiar foto' : 'Tomar foto'}
            variant="secondary"
            disabled={submitting}
            onPress={() => void pickImage('camera')}
          />
          <AppButton
            icon="🖼️"
            title={imageUri ? 'Elegir otra' : 'Elegir de galería'}
            variant="outline"
            disabled={submitting}
            onPress={() => void pickImage('library')}
          />
        </View>
      </View>
      <Field
        label="Descripción / referencia de la calle"
        placeholder="Ej. Acumulación de basura en la esquina de Jirón Bellavista y calle principal..."
        multiline
        maxLength={300}
        value={description}
        onChangeText={setDescription}
        editable={!submitting}
      />
      <Text type="small" themeColor="textSecondary" style={styles.counter}>
        {description.length}/300 caracteres
      </Text>
    </Card>

    {/* Tipo de desecho y volumen */}
    <Card>
      <View style={styles.sectionHeader}>
        <Text type="subtitle">Tipo y volumen de desecho</Text>
      </View>
      <View style={styles.chipsContainer}>
        <Chips
          values={['bolsa-domiciliario', 'montículo-grande', 'escombros-desmonte', 'residuos-mixteados']}
          value={wasteType}
          onChange={selectWasteType}
        />
      </View>
      <Field
        label="Volumen estimado"
        placeholder="Ej. 3 bolsas, montículo mediano, etc."
        value={volume}
        onChangeText={setVolume}
        keyboardType="default"
        editable={!submitting}
      />
    </Card>

    {/* Botón de enviar */}
    <View style={styles.buttonContainer}>
      <AppButton
        icon="→"
        title="Enviar alerta"
        loading={submitting}
        disabled={locating || !lat.trim() || !lng.trim() || !description.trim() || !wasteType || !volume}
        onPress={() => void submit()}
        color="#F28A1E"
      />
    </View>

    {success && <Notice success>✓ Tu alerta fue enviada exitosamente al municipio. Gracias por cuidar Pillcomarca.</Notice>}
    {error && <Notice error>{error}</Notice>}

    {/* Historial de alertas propias */}
    <Card>
      <View style={styles.sectionHeader}>
        <Text type="subtitle">Mi historial de alertas</Text>
      </View>
      {alerts.length === 0 ? (
        <EmptyState title="Sin alertas aún" description="Tus reportes aparecerán aquí una vez enviados." icon="📝" />
      ) : (
        alerts.map((r) => <Card key={r.id} style={styles.alertCard}>
          <View style={styles.alertRow}>
            <View style={styles.alertStatusBadge}>
              <Text type="smallBold" style={statusStyle(r.estado ?? '')}>{estadoLabel(r.estado ?? '')}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text type="smallBold">{r.descripcion}</Text>
              <Text type="small" themeColor="textSecondary">
                {new Intl.DateTimeFormat('es-PE', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(r.created_at ?? new Date().toISOString()))}
              </Text>
            </View>
            {r.foto_url && <View style={styles.photoThumb}><Text type="small" themeColor="textSecondary">📸</Text></View>}
          </View>
        </Card>
      ))}
    </Card>
    </>}

    {mode === 'help' && <>
      <Card style={styles.helpCard}>
        <View style={styles.helpHead}>
          <View style={styles.helpIcon}><Text style={styles.helpEmoji}>💡</Text></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text type="subtitle">Centro de ayuda</Text>
            <Text type="small" themeColor="textSecondary">
              Guías para separar residuos, revisar tu cronograma o escribirle a la municipalidad.
            </Text>
          </View>
        </View>
        <View style={styles.helpTopics}>
          <Text type="small" themeColor="textSecondary">• Cómo separar residuos aprovechables</Text>
          <Text type="small" themeColor="textSecondary">• Revisar el cronograma distrital</Text>
          <Text type="small" themeColor="textSecondary">• Enviar una solicitud al municipio</Text>
        </View>
        <AppButton icon="💡" title="Abrir centro de ayuda"
          onPress={() => router.push('/help-tutorials')} />
        <AppButton icon="🚨" variant="secondary" title="Volver al reporte"
          onPress={() => setMode('report')} />
      </Card>
    </>}
  </AppScreen>;
}

const statusStyle = (estado: string): TextStyle => {
  const colors: Record<string, string> = {
    pendiente: '#F28A1E',   // naranja
    validado: '#0F62D6',    // azul
    en_atencion: '#1E40AF', // azul profundo
    atendido: '#0E7490',    // azul petróleo
  };
  return { backgroundColor: colors[estado] || '#64748B', color: '#FFFFFF', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 999, fontSize: 11, fontWeight: '600' } as TextStyle;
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
  screen: { flex: 1, backgroundColor: UI.background },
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
  locationContainer: { padding: 12 },
  locationBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  locationIcon: { fontSize: 20, lineHeight: 26 },
  imageWrapper: { padding: 12 },
  photoHint: { marginBottom: 10 },
  photoButtons: { gap: 8 },
  previewContainer: { alignItems: 'center', marginTop: 8 },
  imagePreview: { width: 150, height: 150, borderRadius: 12, marginBottom: 8 },
  removePreview: { marginTop: 4, alignSelf: 'flex-end', padding: 4 },
  removeText: { color: UI.danger, fontWeight: '600' },
  chipsContainer: { padding: 8, gap: 8, flexWrap: 'wrap' },
  buttonContainer: { padding: 12, gap: 8 },
  alertCard: { padding: 12 },
  alertRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  alertStatusBadge: { width: 'auto' },
  photoThumb: { width: 24, height: 24, borderRadius: 6, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  counter: { color: UI.muted, fontSize: 12, lineHeight: 17, textAlign: 'right' },
});
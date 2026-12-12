import { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Card, Chips, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { isCoordinate, type Coordinate } from '@/lib/georeferencing';
import { createReport, uploadReportPhoto } from '@/lib/reports';
import { useSession } from '@/lib/session';

const WASTE_TYPES = [
  { id: 'bolsa-domiciliario', label: 'Bolsa domiciliaria' },
  { id: 'montículo-grande', label: 'Montículo grande' },
  { id: 'escombros-desmonte', label: 'Escombros / desmonte' },
  { id: 'residuos-mixteados', label: 'Residuos mezclados' },
];

/**
 * Flujo único de "Alerta Residuos": el vecino describe el punto, captura su
 * ubicación automáticamente, adjunta una foto opcional y envía el reporte.
 */
export function AlertComposer({ onCreated }: { onCreated?: () => void }) {
  const { profile } = useSession();
  const [description, setDescription] = useState('');
  const [volume, setVolume] = useState('');
  const [wasteType, setWasteType] = useState('');
  const [coordinate, setCoordinate] = useState<Coordinate | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const autoLocated = useRef(false);

  // Captura automática al abrir el flujo: el reporte usa las coordenadas del
  // GPS del celular. Si el permiso se niega, queda el botón para reintentar.
  useEffect(() => {
    if (autoLocated.current) return;
    autoLocated.current = true;
    let active = true;
    void (async () => {
      try {
        setLocating(true);
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') {
          if (active) setError('No diste permiso de ubicación. Actívalo y pulsa «Actualizar ubicación».');
          return;
        }
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active) return;
        setCoordinate({ latitude: current.coords.latitude, longitude: current.coords.longitude });
        setError('');
      } catch {
        if (active) setError('No pudimos obtener tu ubicación. Activa el GPS y pulsa «Actualizar ubicación».');
      } finally {
        if (active) setLocating(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const locate = async () => {
    setLocating(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Permite el acceso a tu ubicación para registrar el punto de la alerta.');
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoordinate({ latitude: current.coords.latitude, longitude: current.coords.longitude });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos obtener tu ubicación.');
    } finally {
      setLocating(false);
    }
  };

  const pickImage = async (source: 'camera' | 'library') => {
    if (picking || submitting) return;
    setPicking(true);
    setError('');
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a la cámara para tomar la foto.');
        const result = await ImagePicker.launchCameraAsync({
          quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) setImageUri(result.assets[0].uri);
      } else {
        if (Platform.OS !== 'web') {
          const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!permission.granted) throw new Error('Permite el acceso a tus fotos para adjuntar la evidencia.');
        }
        const result = await ImagePicker.launchImageLibraryAsync({
          quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) setImageUri(result.assets[0].uri);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const submit = async () => {
    if (submitting || picking) return;
    setError(''); setSuccess('');
    if (!profile) { setError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
    if (!coordinate || !isCoordinate(coordinate)) {
      setError('Necesitamos tu ubicación actual para registrar el punto de la alerta.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Describe el problema con al menos 10 caracteres.');
      return;
    }
    if (!wasteType) { setError('Selecciona el tipo de desecho acumulado.'); return; }
    if (!volume.trim()) { setError('Ingresa el volumen estimado del punto crítico.'); return; }

    setSubmitting(true);
    try {
      let photoUrl: string | null = null;
      if (imageUri) {
        photoUrl = await uploadReportPhoto(imageUri, profile.id);
        if (!photoUrl) {
          setError('No pudimos subir la foto. Usa una imagen JPG o PNG de menos de 5 MB. Si estás en el celular, actualiza a la versión 1.0.9 e inténtalo otra vez.');
          return;
        }
      }
      await createReport(
        description,
        coordinate,
        profile.id,
        volume.trim(),
        wasteType,
        photoUrl,
        profile.role === 'conductor' || profile.role === 'cuadrilla' ? 'conductor' : 'ciudadano',
      );
      setSuccess(photoUrl
        ? 'Alerta enviada con foto. El equipo de limpieza ya puede verla.'
        : 'Alerta enviada. El equipo de limpieza ya puede verla.');
      setDescription('');
      setVolume('');
      setWasteType('');
      setImageUri(null);
      onCreated?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos enviar la alerta.');
    } finally {
      setSubmitting(false);
    }
  };

  return <Card style={styles.card}>
    <View style={{ gap: 4 }}>
      <Text type="subtitle">Nueva alerta ciudadana</Text>
      <Text type="small" themeColor="textSecondary">
        Tomamos las coordenadas de tu ubicación automáticamente. Si no son exactas, pulsa «Actualizar ubicación» estando en el punto.
      </Text>
    </View>

    {success ? <Notice success>{success}</Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}

    <View style={styles.locationBox}>
      <Text style={styles.locationIcon}>📍</Text>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold">{coordinate ? 'Tu ubicación registrada' : 'Ubicación pendiente'}</Text>
        <Text type="small" themeColor="textSecondary">
          {locating
            ? 'Obteniendo tus coordenadas…'
            : coordinate
              ? `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`
              : 'Activa el GPS y usa tu ubicación actual.'}
        </Text>
      </View>
    </View>

    <View style={styles.locationActions}>
      <AppButton compact variant="secondary" icon="📍" title={locating ? 'Ubicando…' : 'Actualizar ubicación'}
        loading={locating} disabled={submitting} onPress={() => void locate()} />
    </View>

    <Chips values={WASTE_TYPES.map((item) => item.label)} value={WASTE_TYPES.find((item) => item.id === wasteType)?.label ?? ''}
      onChange={(label) => {
        const next = WASTE_TYPES.find((item) => item.label === label);
        setWasteType(next?.id ?? '');
      }} />

    <Field label="Volumen estimado" placeholder="Ej. 3 bolsas, montículo mediano"
      value={volume} onChangeText={setVolume} editable={!submitting} maxLength={120} />

    <Field label="Descripción" multiline placeholder="¿Qué ocurre y dónde está el punto? Incluye una referencia."
      value={description} onChangeText={setDescription} editable={!submitting} maxLength={600} />
    <Text type="small" themeColor="textSecondary" style={styles.counter}>{description.length}/600 · mínimo 10</Text>

    <View style={styles.photoBox}>
      <Text type="smallBold">Foto de evidencia (opcional)</Text>
      {imageUri ? <Image source={{ uri: imageUri }} style={styles.photo} accessibilityLabel="Foto de la alerta" /> : null}
      <View style={styles.photoActions}>
        <AppButton compact variant="secondary" icon="📷" title={imageUri ? 'Cambiar foto' : 'Tomar foto'}
          loading={picking} disabled={submitting} onPress={() => void pickImage('camera')} />
        <AppButton compact variant="outline" icon="🖼" title="Elegir de galería"
          disabled={picking || submitting} onPress={() => void pickImage('library')} />
        {imageUri ? <AppButton compact variant="danger" title="Quitar foto"
          disabled={submitting} onPress={() => setImageUri(null)} /> : null}
      </View>
    </View>

    <AppButton icon="📨" title={submitting ? 'Enviando…' : 'Enviar alerta ciudadana'}
      loading={submitting} disabled={picking || locating || !coordinate}
      onPress={() => void submit()} color="#F28A1E" />
  </Card>;
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  locationBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  locationIcon: { fontSize: 20, lineHeight: 26 },
  locationActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  counter: { fontSize: 11, textAlign: 'right' },
  photoBox: { gap: 8 },
  photo: { width: 150, height: 150, borderRadius: 12, backgroundColor: '#E6EBF3' },
  photoActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

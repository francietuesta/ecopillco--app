import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { pickImageFromLibrary } from '@/lib/pick-image';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, AppScreen, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { ReportsCenter } from '@/components/ui/reports-center';
import { useSession } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';
import {
  SUPPORT_CATEGORIES, createSupportRequest,
  formatRequestDate, loadMySupportRequests, supportCategory, supportStatus,
  syncPendingSupportRequests, uploadSupportPhoto, type SupportCategory, type SupportRequest,
} from '@/lib/support-requests';

/**
 * Módulo 7 · Centro de Ayuda.
 *
 * El vecino escribe desde el celular qué necesita; la solicitud aparece en la
 * bandeja del Centro de ayuda del panel administrativo. Los conductores usan el
 * mismo formulario y además ven las guías operativas.
 */

type Guide = {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  steps: string[];
};

const CITIZEN_GUIDES: Guide[] = [
  {
    id: 'separar',
    title: 'Cómo separar residuos aprovechables',
    description: 'Clasifica plástico, papel, cartón, vidrio y metales en casa antes de sacar tus residuos.',
    icon: '🗑️',
    color: UI.primary,
    steps: [
      'Separa los residuos en dos bolsas: aprovechables y no aprovechables.',
      'Enjuaga rápidamente envases de plástico y vidrio para evitar olores.',
      'Compacta cartón y papel para que ocupen menos espacio.',
      'Saca las bolsas solo el día que corresponde a tu sector.',
    ],
  },
  {
    id: 'cronograma',
    title: 'Revisar el cronograma distrital',
    description: 'Consulta los días, turnos y rutas de recolección selectiva de tu sector.',
    icon: '📅',
    color: UI.primaryBright,
    steps: [
      'Abre la sección Cronograma en la app.',
      'Ubica tu zona: Cayhuayna o Pillcomarca centro.',
      'Revisa el día y el horario del turno de tu ruta.',
      'Activa los recordatorios para no perder el recojo.',
    ],
  },
  {
    id: 'reporte',
    title: 'Reportar un punto crítico',
    description: 'Avisa al equipo de limpieza sobre acumulación de basura, escombros o quema de residuos.',
    icon: '⚠️',
    color: '#EF4444',
    steps: [
      'Entra a Alerta Residuos: la app toma tus coordenadas automáticamente.',
      'Describe lo que observas y agrega una foto si es posible.',
      'Envía el reporte; el equipo de limpieza lo revisará.',
    ],
  },
];

const OPERATIVE_GUIDES: Guide[] = [
  {
    id: 'recorrido',
    title: 'Iniciar y finalizar el recorrido',
    description: 'Registra el inicio y el cierre del turno de recolección de tu ruta asignada.',
    icon: '🚛',
    color: UI.primary,
    steps: [
      'Abre Mi ruta y revisa la cuadrilla y el horario del día.',
      'Pulsa Iniciar recorrido al salir del punto de encuentro.',
      'Atiende los puntos y reporta cualquier desvío.',
      'Pulsa Finalizar recorrido al terminar la última calle.',
    ],
  },
  {
    id: 'pesaje',
    title: 'Registrar tipificación y pesaje',
    description: 'Registra cuántos kilogramos recolectaste de cada material aprovechable.',
    icon: '⚖️',
    color: UI.primaryBright,
    steps: [
      'Entra a Registro de campo y elige el tipo de residuo.',
      'Pesa el material y escribe los kilogramos.',
      'Indica el sector y, si hubo un problema, la incidencia.',
      'Guarda el registro: se sincroniza al recuperar conexión.',
    ],
  },
  {
    id: 'segregacion',
    title: 'Registrar una segregación con el DNI',
    description: 'Asocia el material separado en origen al DNI del vecino y adjunta una foto.',
    icon: '📷',
    color: '#0F62D6',
    steps: [
      'En Tipificación solo se registra segregación: escanea el QR del DNI del vecino o escribe sus 8 dígitos.',
      'El formulario se desbloquea solo cuando el DNI figura en el padrón y muestra su titular, dirección y ruta.',
      'Selecciona materiales, pesos y la foto de evidencia; guarda la entrega asociada a ese DNI.',
    ],
  },
  {
    id: 'incidencias',
    title: 'Reportar incidencias y evidencias',
    description: 'Documenta obstrucciones, rechazos de material o problemas operativos.',
    icon: '📸',
    color: '#F28A1E',
    steps: [
      'Selecciona la incidencia correspondiente en el registro.',
      'Toma una foto clara de la evidencia.',
      'Escribe una observación breve y concreta.',
      'Envía el registro; el panel administrativo lo verá al instante.',
    ],
  },
];

function GuideCard({ guide }: { guide: Guide }) {
  return <Card style={styles.guideCard}>
    <View style={styles.guideHeader}>
      <View style={[styles.guideIconBox, { backgroundColor: `${guide.color}14` }]}>
        <Text style={styles.guideIcon}>{guide.icon}</Text>
      </View>
      <Text type="subtitle" style={styles.guideTitle}>{guide.title}</Text>
    </View>
    <Text type="small" themeColor="textSecondary">{guide.description}</Text>
    <View style={styles.steps}>
      {guide.steps.map((step, index) => <View key={step} style={styles.step}>
        <View style={[styles.stepNumber, { backgroundColor: `${guide.color}18` }]}>
          <Text style={[styles.stepNumberText, { color: guide.color }]}>{index + 1}</Text>
        </View>
        <Text type="small" style={styles.stepText}>{step}</Text>
      </View>)}
    </View>
  </Card>;
}

/* ----------------------------- Vecino / conductor ------------------------- */

/** Acepta coma o punto decimal; devuelve null si falta un valor o está fuera de rango. */
function parseCoordinates(lat: string, lng: string): { latitude: number; longitude: number } | null {
  if (!lat.trim() || !lng.trim()) return null;
  const latitude = Number(lat.replace(',', '.'));
  const longitude = Number(lng.replace(',', '.'));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function CitizenHelpScreen({ role }: { role: 'ciudadano' | 'conductor' }) {
  const { profile } = useSession();
  const [categoria, setCategoria] = useState<SupportCategory>('recoleccion');
  const [mensaje, setMensaje] = useState('');
  const [contacto, setContacto] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);
  const [imagen, setImagen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [mine, setMine] = useState<SupportRequest[]>([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      // Reintenta enviar al panel las solicitudes que quedaron en el teléfono
      // (sin conexión o con la subida de la foto pendiente) antes de listarlas.
      try { await syncPendingSupportRequests(); } catch { /* se reintenta al abrir de nuevo */ }
      const items = await loadMySupportRequests(profile?.id);
      if (!active) return;
      setMine(items);
      setLoadingMine(false);
    })();
    return () => { active = false; };
  }, [profile?.id, version]);

  const pickImage = async (source: 'camera' | 'library') => {
    if (picking || sending) return;
    setPicking(true);
    setError('');
    try {
      const picked = await pickImageFromLibrary({ source, aspect: [4, 3] });
      if (picked) setImagen(picked.uri);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const coordenadas = parseCoordinates(lat, lng);

  const locate = async () => {
    if (locating || sending) return;
    setLocating(true);
    setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Permite el acceso a tu ubicación o escribe las coordenadas manualmente.');
      }
      const coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
      setLat(coords.latitude.toFixed(6));
      setLng(coords.longitude.toFixed(6));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos obtener tu ubicación. Escribe las coordenadas manualmente.');
    } finally {
      setLocating(false);
    }
  };

  const send = async () => {
    setFeedback('');
    setError('');
    if (!profile) { goToLogin('register'); return; }
    if (mensaje.trim().length < 10) {
      setError('Cuéntanos un poco más: escribe al menos 10 caracteres sobre lo que necesitas.');
      return;
    }
    const hasCoordinates = lat.trim() !== '' || lng.trim() !== '';
    if (hasCoordinates && !coordenadas) {
      setError('Escribe latitud y longitud válidas, por ejemplo -9.9615 y -76.2442, o usa tu ubicación actual.');
      return;
    }
    setSending(true);
    let punto = coordenadas;
    if (role === 'conductor' && !punto) {
      // Las alertas del conductor se muestran en el mapa del ciudadano: si no
      // escribió coordenadas, intentamos tomarlas del GPS antes de enviar.
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status === 'granted') {
          const coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
          punto = { latitude: coords.latitude, longitude: coords.longitude };
          setLat(coords.latitude.toFixed(6));
          setLng(coords.longitude.toFixed(6));
        }
      } catch { /* se muestra el mensaje de abajo */ }
      if (!punto) {
        setSending(false);
        setError('Indica la ubicación del incidente con «Usar mi ubicación actual» o escribe latitud y longitud. Así los vecinos podrán verlo en el mapa.');
        return;
      }
    }
    // La foto es opcional: si falla la subida, la solicitud se envía igual.
    const imagenUrl = imagen ? await uploadSupportPhoto(imagen, profile?.id) : null;
    const result = await createSupportRequest({
      usuarioId: profile?.id ?? null,
      nombre: profile?.name || 'Vecino',
      contacto,
      categoria,
      rol: role,
      mensaje,
      imagenUrl,
      imagenLocal: imagen,
      coordenadas: role === 'conductor' ? punto : null,
    });
    setSending(false);
    setMensaje('');
    setContacto('');
    setLat('');
    setLng('');
    setImagen(null);
    const photoWarning = imagen && !imagenUrl
      ? ' La foto no se pudo subir al panel; quedó guardada en tu dispositivo.'
      : '';
    setFeedback((result.synced
      ? role === 'conductor'
        ? 'Reporte de incidente enviado. La municipalidad y los vecinos podrán verlo en la app.'
        : 'Solicitud enviada. El equipo de limpieza la verá en el Centro de ayuda del panel y te responderá por el contacto que dejaste.'
      : role === 'conductor'
        ? 'Reporte guardado en este dispositivo. Se enviará a la municipalidad cuando recuperes la conexión.'
        : 'Solicitud guardada en este dispositivo. El equipo de limpieza la verá en el panel cuando se sincronice la conexión.') + photoWarning);
    setVersion((value) => value + 1);
  };

  return <AppScreen title={role === 'conductor' ? 'Reportes de incidentes' : 'Centro de Ayuda'}
    subtitle={role === 'conductor' ? 'Pillcomarca · Equipo de recolección' : 'Pillcomarca · EcoPillco'}>
    <View style={styles.topRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">{role === 'conductor' ? 'Reporta un incidente de tu jornada' : '¿Qué necesitas?'}</Text>
        <Text type="small" themeColor="textSecondary">
          {role === 'conductor'
            ? 'Registra obstáculos, rechazos de material o problemas operativos. El reporte será visible en el panel administrativo y en la app del ciudadano.'
            : 'Escríbenos tu consulta o problema. El equipo de limpieza la lee en el Centro de ayuda del panel administrativo.'}
        </Text>
      </View>
      <Badge tone="green" dot>{profile?.name || (role === 'conductor' ? 'Conductor' : 'Vecino')}</Badge>
    </View>

    {feedback ? <Notice success>{feedback}</Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}

    <SectionTitle>{role === 'conductor' ? 'Nuevo reporte de incidente' : 'Escribe tu solicitud'}</SectionTitle>

    <Card style={styles.formCard}>
      <View style={styles.formGroup}>
        <Text type="smallBold" style={styles.formLabel}>
          {role === 'conductor' ? 'Tipo de incidente' : '¿Sobre qué necesitas ayuda?'}
        </Text>
        <Chips values={SUPPORT_CATEGORIES.map((item) => item.label)}
          value={supportCategory(categoria).label}
          onChange={(label) => {
            const next = SUPPORT_CATEGORIES.find((item) => item.label === label);
            if (next) setCategoria(next.id);
          }} />
      </View>

      <Field label={role === 'conductor' ? 'Describe el incidente' : '¿Qué necesitas?'} multiline value={mensaje} onChangeText={setMensaje}
        placeholder={role === 'conductor'
          ? 'Ej. La vía está bloqueada por escombros y no pudimos completar la ruta…'
          : 'Ej. En mi calle no pasó el camión esta semana y hay bolsas acumuladas…'}
        maxLength={2000} hint={`${mensaje.trim().length}/2000 caracteres`} />

      <Field label="Teléfono o correo para responderte (opcional)" icon="📞" value={contacto}
        onChangeText={setContacto} placeholder="Ej. 987 654 321" maxLength={120} />

      {role === 'conductor' ? <View style={styles.coordsGroup}>
        <Text type="smallBold" style={styles.formLabel}>Coordenadas del punto (para el mapa)</Text>
        <Text type="small" themeColor="textSecondary">
          Adjunta la ubicación exacta del lugar que reportas; aparecerá en el mapa de los ciudadanos. Puedes tomarla con el GPS del celular o escribirla manualmente.
        </Text>
        <View style={styles.coordsRow}>
          <View style={styles.coordCell}>
            <Field label="Latitud" icon="📍" placeholder="Ej. -9.9615" value={lat} onChangeText={setLat}
              keyboardType="numbers-and-punctuation" editable={!sending} maxLength={20} />
          </View>
          <View style={styles.coordCell}>
            <Field label="Longitud" icon="🧭" placeholder="Ej. -76.2442" value={lng} onChangeText={setLng}
              keyboardType="numbers-and-punctuation" editable={!sending} maxLength={20} />
          </View>
        </View>
        <View style={styles.photoButtons}>
          <AppButton compact icon="📡" variant="secondary" title="Usar mi ubicación actual"
            loading={locating} disabled={sending || picking} onPress={() => void locate()} />
          {lat.trim() || lng.trim() ? <AppButton compact variant="outline" title="Borrar coordenadas"
            disabled={sending || locating} onPress={() => { setLat(''); setLng(''); }} /> : null}
        </View>
        {coordenadas ? <Text type="small" themeColor="textSecondary">
          Coordenadas listas: {coordenadas.latitude.toFixed(6)}, {coordenadas.longitude.toFixed(6)}
        </Text> : null}
      </View> : null}

      <View style={styles.photoGroup}>
        <Text type="smallBold" style={styles.formLabel}>Foto de referencia (opcional)</Text>
        <Text type="small" themeColor="textSecondary">
          Toma una foto desde la app o sube una imagen de tu galería: residuos acumulados, evidencia de la ruta o el problema que reportas.
        </Text>
        {imagen ? <View style={styles.photoPreviewBox}>
          <Image source={{ uri: imagen }} style={styles.photoPreview} accessibilityLabel="Foto adjunta a la solicitud" />
          <Pressable accessibilityRole="button" accessibilityLabel="Quitar foto adjunta" hitSlop={8}
            disabled={sending} onPress={() => setImagen(null)}>
            <Text type="smallBold" style={styles.photoRemove}>Quitar foto</Text>
          </Pressable>
        </View> : null}
        <View style={styles.photoButtons}>
          <AppButton compact icon="📷" variant="secondary" title={imagen ? 'Cambiar foto' : 'Tomar foto'}
            loading={picking} disabled={sending} onPress={() => void pickImage('camera')} />
          <AppButton compact icon="🖼️" variant="outline" title={imagen ? 'Elegir otra' : 'Subir foto'}
            disabled={picking || sending} onPress={() => void pickImage('library')} />
        </View>
      </View>

      <AppButton title={sending ? 'Enviando…' : role === 'conductor' ? 'Enviar reporte de incidente' : 'Enviar al equipo de limpieza'} icon="📨"
        loading={sending} disabled={sending || picking || mensaje.trim().length < 10} onPress={() => void send()} />
    </Card>

    <SectionTitle action={<Badge tone="gray">{mine.length}</Badge>}>
      {role === 'conductor' ? 'Mis reportes de incidentes' : 'Mis solicitudes'}
    </SectionTitle>
    {loadingMine ? <ActivityIndicator color={UI.primary} />
      : mine.length ? mine.map((request) => <RequestSummary key={request.id} request={request} />)
        : <EmptyState icon="📭" title={role === 'conductor' ? 'Aún no enviaste reportes de incidentes' : 'Aún no enviaste solicitudes'}
          description={role === 'conductor'
            ? 'Cuando reportes una incidencia de tu jornada, verás aquí su estado y la respuesta municipal.'
            : 'Cuando escribas lo que necesitas, verás aquí el estado de tu pedido.'} />}

    <SectionTitle action={<Badge tone="gray">{role === 'conductor' ? OPERATIVE_GUIDES.length + CITIZEN_GUIDES.length : CITIZEN_GUIDES.length} guías</Badge>}>
      Guías paso a paso
    </SectionTitle>
    {(role === 'conductor' ? OPERATIVE_GUIDES : CITIZEN_GUIDES).map((guide) => <GuideCard key={guide.id} guide={guide} />)}
    {role === 'conductor' ? CITIZEN_GUIDES.map((guide) => <GuideCard key={guide.id} guide={guide} />) : null}
  </AppScreen>;
}

function RequestSummary({ request }: { request: SupportRequest }) {
  const category = supportCategory(request.categoria);
  const status = supportStatus(request.estado);
  return <Card style={styles.requestCard}>
    <View style={styles.requestHead}>
      <View style={styles.requestIcon}><Text style={styles.requestEmoji}>{category.icon}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="smallBold">{category.label}</Text>
        <Text type="small" themeColor="textSecondary">{formatRequestDate(request.created_at)}</Text>
      </View>
      <Badge tone={status.tone}>{status.label}</Badge>
    </View>
    <Text type="small" style={styles.requestMessage}>{request.mensaje}</Text>
    {request.latitud !== null && request.longitud !== null
      ? <Text type="small" themeColor="textSecondary">
        📍 Coordenadas: {request.latitud.toFixed(5)}, {request.longitud.toFixed(5)}
      </Text>
      : null}
    {request.imagen_url ? <Image source={{ uri: request.imagen_url }} style={styles.attachment}
      accessibilityLabel="Foto adjunta a la solicitud" /> : null}
    {request.respuesta ? <View style={styles.replyBox}>
      <Text type="smallBold" style={styles.replyTitle}>Respuesta del equipo de limpieza</Text>
      <Text type="small" style={styles.replyText}>{request.respuesta}</Text>
    </View> : null}
  </Card>;
}

/* -------------------------------- Administrador --------------------------- */

function AdminHelpCenter() {
  return <AppScreen title="Reportes y Ayuda" subtitle="Pillcomarca · Panel de ayuda">
    <ReportsCenter />
  </AppScreen>;
}

export default function HelpTutorialsScreen() {
  const { profile } = useSession();
  if (profile?.role === 'administrativo' || profile?.role === 'supervisor') return <AdminHelpCenter />;
  return <CitizenHelpScreen role={profile?.role === 'conductor' ? 'conductor' : 'ciudadano'} />;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  statsRow: { flexDirection: 'row', gap: 10 },
  formCard: { gap: 14 },
  formGroup: { gap: 8 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  coordsGroup: { gap: 8 },
  coordsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  coordCell: { flex: 1, minWidth: 140 },
  photoGroup: { gap: 8 },
  photoPreviewBox: { alignItems: 'flex-start', gap: 6 },
  photoPreview: { width: 148, height: 148, borderRadius: 14, backgroundColor: '#E6EBF3' },
  photoRemove: { color: UI.danger },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  attachment: { width: '100%', maxWidth: 360, aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: '#E6EBF3' },
  adminPhotoBox: { gap: 4 },
  photoCaption: { fontSize: 11.5, lineHeight: 16 },
  guideCard: { gap: 10 },
  guideHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  guideIconBox: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  guideIcon: { fontSize: 20, lineHeight: 26 },
  guideTitle: { flex: 1, minWidth: 0 },
  steps: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  stepNumber: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepNumberText: { fontSize: 11, lineHeight: 16, fontWeight: '800' },
  stepText: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 18 },
  requestCard: { gap: 10 },
  requestHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  requestIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.tint },
  requestEmoji: { fontSize: 19, lineHeight: 25 },
  requestMessage: { fontSize: 13, lineHeight: 19, color: UI.ink },
  contact: { fontSize: 12, lineHeight: 17 },
  replyBox: { gap: 3, backgroundColor: UI.tint, borderRadius: 12, padding: 11 },
  replyTitle: { color: UI.primaryDark, fontSize: 12 },
  replyText: { fontSize: 12.5, lineHeight: 18, color: UI.primaryDark },
  requestActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
});

import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, AppScreen, Badge, Card, Chips, EmptyState, Field, Notice, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';
import {
  DEMO_SUPPORT_REQUESTS, SUPPORT_CATEGORIES, createSupportRequest,
  formatRequestDate, loadMySupportRequests, loadSupportRequests, supportCategory, supportStatus,
  updateSupportRequest, uploadSupportPhoto, type SupportCategory, type SupportRequest, type SupportStatus,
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
    description: 'Avisa a la municipalidad sobre acumulación de basura, escombros o quema de residuos.',
    icon: '⚠️',
    color: '#EF4444',
    steps: [
      'Entra a Alerta Residuos y ubica el punto en el mapa.',
      'Describe lo que observas y agrega una foto si es posible.',
      'Selecciona el volumen: pequeño, mediano o grande.',
      'Envía el reporte; el equipo municipal lo revisará.',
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
    title: 'Registrar una segregación con QR',
    description: 'Asocia el material separado en origen al código del vecino y adjunta una foto.',
    icon: '📷',
    color: '#0F62D6',
    steps: [
      'En Tipificación elige el tipo «Segregación».',
      'Escanea el QR de la tarjeta del vecino o escribe el código ECO-SEG-0000.',
      'Toma una foto o sube una imagen como evidencia (opcional).',
      'Completa los materiales y guarda: el código y la foto quedan en el registro.',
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

function CitizenHelpScreen({ role }: { role: 'ciudadano' | 'conductor' }) {
  const { profile } = useSession();
  const [categoria, setCategoria] = useState<SupportCategory>('recoleccion');
  const [mensaje, setMensaje] = useState('');
  const [contacto, setContacto] = useState('');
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
    void loadMySupportRequests(profile?.id).then((items) => {
      if (!active) return;
      setMine(items);
      setLoadingMine(false);
    });
    return () => { active = false; };
  }, [profile?.id, version]);

  const pickImage = async (source: 'camera' | 'library') => {
    if (picking || sending) return;
    setPicking(true);
    setError('');
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Permite el acceso a la cámara para tomar la foto.');
        const result = await ImagePicker.launchCameraAsync({
          quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) setImagen(result.assets[0].uri);
      } else {
        // En web el navegador abre su propio selector; no hace falta pedir permiso.
        if (Platform.OS !== 'web') {
          const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!permission.granted) throw new Error('Permite el acceso a tus fotos para adjuntar la imagen.');
        }
        const result = await ImagePicker.launchImageLibraryAsync({
          quality: 0.45, allowsEditing: true, aspect: [4, 3], mediaTypes: ['images'],
        });
        if (!result.canceled && result.assets?.[0]) setImagen(result.assets[0].uri);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pudimos abrir la cámara o la galería.');
    } finally {
      setPicking(false);
    }
  };

  const send = async () => {
    setFeedback('');
    setError('');
    if (mensaje.trim().length < 10) {
      setError('Cuéntanos un poco más: escribe al menos 10 caracteres sobre lo que necesitas.');
      return;
    }
    setSending(true);
    // La foto es opcional: si falla la subida, la solicitud se envía igual.
    const imagenUrl = imagen ? await uploadSupportPhoto(imagen, profile?.id) : null;
    const result = await createSupportRequest({
      usuarioId: profile?.id ?? null,
      nombre: profile?.name || 'Vecino',
      contacto,
      categoria,
      mensaje,
      imagenUrl,
      imagenLocal: imagen,
    });
    setSending(false);
    setMensaje('');
    setContacto('');
    setImagen(null);
    const photoWarning = imagen && !imagenUrl
      ? ' La foto no se pudo subir al panel; quedó guardada en tu dispositivo.'
      : '';
    setFeedback((result.synced
      ? 'Solicitud enviada. El equipo municipal la verá en el Centro de ayuda del panel y te responderá por el contacto que dejaste.'
      : 'Solicitud guardada en este dispositivo. El equipo municipal la verá en el panel cuando se sincronice la conexión.') + photoWarning);
    setVersion((value) => value + 1);
  };

  return <AppScreen title="Centro de Ayuda" subtitle="Pillcomarca · EcoPillco">
    <View style={styles.topRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">¿Qué necesitas?</Text>
        <Text type="small" themeColor="textSecondary">
          Escríbenos tu consulta o problema. El equipo municipal la lee en el Centro de ayuda del panel administrativo.
        </Text>
      </View>
      <Badge tone="green" dot>{profile?.name || 'Vecino'}</Badge>
    </View>

    {feedback ? <Notice success>{feedback}</Notice> : null}
    {error ? <Notice error>{error}</Notice> : null}

    <SectionTitle>Escribe tu solicitud</SectionTitle>

    <Card style={styles.formCard}>
      <View style={styles.formGroup}>
        <Text type="smallBold" style={styles.formLabel}>¿Sobre qué necesitas ayuda?</Text>
        <Chips values={SUPPORT_CATEGORIES.map((item) => item.label)}
          value={supportCategory(categoria).label}
          onChange={(label) => {
            const next = SUPPORT_CATEGORIES.find((item) => item.label === label);
            if (next) setCategoria(next.id);
          }} />
      </View>

      <Field label="¿Qué necesitas?" multiline value={mensaje} onChangeText={setMensaje}
        placeholder="Ej. En mi calle no pasó el camión esta semana y hay bolsas acumuladas…"
        maxLength={2000} hint={`${mensaje.trim().length}/2000 caracteres`} />

      <Field label="Teléfono o correo para responderte (opcional)" icon="📞" value={contacto}
        onChangeText={setContacto} placeholder="Ej. 987 654 321" maxLength={120} />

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

      <AppButton title={sending ? 'Enviando…' : 'Enviar al equipo municipal'} icon="📨"
        loading={sending} disabled={sending || picking || mensaje.trim().length < 10} onPress={() => void send()} />
    </Card>

    <SectionTitle action={<Badge tone="gray">{mine.length}</Badge>}>Mis solicitudes</SectionTitle>
    {loadingMine ? <ActivityIndicator color={UI.primary} />
      : mine.length ? mine.map((request) => <RequestSummary key={request.id} request={request} />)
        : <EmptyState icon="📭" title="Aún no enviaste solicitudes"
          description="Cuando escribas lo que necesitas, verás aquí el estado de tu pedido." />}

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
    {request.imagen_url ? <Image source={{ uri: request.imagen_url }} style={styles.attachment}
      accessibilityLabel="Foto adjunta a la solicitud" /> : null}
    {request.respuesta ? <View style={styles.replyBox}>
      <Text type="smallBold" style={styles.replyTitle}>Respuesta de la municipalidad</Text>
      <Text type="small" style={styles.replyText}>{request.respuesta}</Text>
    </View> : null}
  </Card>;
}

/* -------------------------------- Administrador --------------------------- */

const FILTERS = ['Pendientes', 'En revisión', 'Atendidas', 'Todas'] as const;
type Filter = typeof FILTERS[number];

function matchesFilter(request: SupportRequest, filter: Filter) {
  if (filter === 'Todas') return true;
  if (filter === 'Pendientes') return request.estado === 'pendiente';
  if (filter === 'En revisión') return request.estado === 'en_revision';
  return request.estado === 'atendida';
}

function AdminRequestCard({ request, onPatch }: {
  request: SupportRequest;
  onPatch: (id: string, patch: { estado?: SupportStatus; respuesta?: string }) => Promise<void>;
}) {
  const category = supportCategory(request.categoria);
  const status = supportStatus(request.estado);
  const [reply, setReply] = useState(request.respuesta);
  const [busy, setBusy] = useState(false);

  const run = async (patch: { estado?: SupportStatus; respuesta?: string }) => {
    setBusy(true);
    await onPatch(request.id, patch);
    setBusy(false);
  };

  const answer = async () => {
    if (!reply.trim()) return;
    await run({ respuesta: reply.trim(), estado: 'atendida' });
  };

  return <Card style={styles.requestCard}>
    <View style={styles.requestHead}>
      <View style={styles.requestIcon}><Text style={styles.requestEmoji}>{category.icon}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text type="subtitle" style={{ fontSize: 15.5, lineHeight: 21 }}>{request.nombre}</Text>
        <Text type="small" themeColor="textSecondary">
          {category.label} · {formatRequestDate(request.created_at)}
        </Text>
      </View>
      <Badge tone={status.tone} dot>{status.label}</Badge>
    </View>

    {request.contacto ? <Text type="small" themeColor="textSecondary" style={styles.contact}>📞 {request.contacto}</Text> : null}

    <Text type="small" style={styles.requestMessage}>{request.mensaje}</Text>

    {request.imagen_url ? <View style={styles.adminPhotoBox}>
      <Image source={{ uri: request.imagen_url }} style={styles.attachment}
        accessibilityLabel="Foto adjunta por el vecino" />
      <Text type="small" themeColor="textSecondary" style={styles.photoCaption}>Foto adjunta por el vecino</Text>
    </View> : null}

    {request.respuesta ? <View style={styles.replyBox}>
      <Text type="smallBold" style={styles.replyTitle}>Respuesta enviada</Text>
      <Text type="small" style={styles.replyText}>{request.respuesta}</Text>
    </View> : null}

    {request.estado === 'atendida'
      ? <AppButton compact variant="outline" title="Reabrir solicitud" disabled={busy}
        onPress={() => void run({ estado: 'pendiente' })} />
      : <>
        <Field label="Respuesta para el vecino" multiline value={reply} onChangeText={setReply}
          placeholder="Escribe una respuesta clara: qué hará la municipalidad y en qué plazo…" maxLength={1500} />
        <View style={styles.requestActions}>
          {request.estado === 'pendiente' ? <AppButton compact variant="secondary" title="Marcar en revisión"
            disabled={busy} onPress={() => void run({ estado: 'en_revision' })} /> : null}
          <AppButton compact title={busy ? 'Guardando…' : 'Responder y cerrar'} loading={busy}
            disabled={busy || !reply.trim()} onPress={() => void answer()} />
        </View>
      </>}
  </Card>;
}

function AdminHelpInbox() {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [filter, setFilter] = useState<Filter>('Pendientes');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void loadSupportRequests().then((result) => {
      if (!active) return;
      setRequests(result.items);
      setDemo(result.demo);
      setLoading(false);
    });
    return () => { active = false; };
  }, [version]);

  const patch = async (id: string, changes: { estado?: SupportStatus; respuesta?: string }) => {
    await updateSupportRequest(id, changes);
    setRequests((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  };

  const count = (estado: SupportStatus) => requests.filter((item) => item.estado === estado).length;
  const visible = requests.filter((item) => matchesFilter(item, filter));

  return <AppScreen title="Centro de Ayuda" subtitle="Pillcomarca · Panel municipal">
    <View style={styles.topRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">Lo que los vecinos necesitan</Text>
        <Text type="small" themeColor="textSecondary">
          Cada mensaje que un vecino escribe desde el celular llega a esta bandeja. Responde y cierra cada solicitud.
        </Text>
      </View>
      <Badge tone={count('pendiente') ? 'amber' : 'green'} dot={count('pendiente') > 0}>
        {count('pendiente') ? `${count('pendiente')} pendiente(s)` : 'Sin pendientes'}
      </Badge>
    </View>

    {demo ? <Notice>
      {`Bandeja de demostración: la tabla solicitudes_ayuda aún no existe en Supabase, así que se muestran ${DEMO_SUPPORT_REQUESTS.length} mensajes de ejemplo y los envíos quedan guardados en este dispositivo. Aplica la migración del Módulo 7 para recibirlos desde todos los celulares.`}
    </Notice> : null}

    <View style={styles.statsRow}>
      <Stat value={count('pendiente')} label="Pendientes" icon="⏳" />
      <Stat value={count('en_revision')} label="En revisión" icon="👀" />
      <Stat value={count('atendida')} label="Atendidas" icon="✅" />
    </View>

    <Chips values={[...FILTERS]} value={filter} onChange={(value) => setFilter(value as Filter)} />

    {loading ? <ActivityIndicator color={UI.primary} />
      : visible.length
        ? visible.map((request) => <AdminRequestCard key={request.id} request={request} onPatch={patch} />)
        : <EmptyState icon="📭" title="No hay solicitudes en esta vista"
          description="Cuando un vecino escriba lo que necesita, aparecerá aquí con su nombre y contacto." />}

    <AppButton secondary title="Actualizar bandeja" loading={loading}
      onPress={() => { setLoading(true); setVersion((value) => value + 1); }} />

    <SectionTitle action={<Badge tone="gray">{CITIZEN_GUIDES.length + OPERATIVE_GUIDES.length} guías</Badge>}>
      Guías que ve el vecino en su app
    </SectionTitle>
    {[...CITIZEN_GUIDES, ...OPERATIVE_GUIDES].map((guide) => <GuideCard key={guide.id} guide={guide} />)}
  </AppScreen>;
}

export default function HelpTutorialsScreen() {
  const { profile } = useSession();
  if (profile?.role === 'administrativo') return <AdminHelpInbox />;
  return <CitizenHelpScreen role={profile?.role === 'conductor' ? 'conductor' : 'ciudadano'} />;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
  statsRow: { flexDirection: 'row', gap: 10 },
  formCard: { gap: 14 },
  formGroup: { gap: 8 },
  formLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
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

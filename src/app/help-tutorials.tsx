import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Notice, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';

/**
 * Módulo 7 · Centro de Ayuda y Tutoriales.
 *
 * Guías rápidas para vecinos (separación de residuos, cronograma, reportes) y
 * para el personal operativo (recorrido, pesaje/tipificación e incidencias).
 * El contenido vive en el código, así que siempre está disponible.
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
    id: 'incidencias',
    title: 'Reportar incidencias y evidencias',
    description: 'Documenta obstrucciones, rechazos de material o problemas operativos.',
    icon: '📸',
    color: '#F59E0B',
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

export default function HelpTutorialsScreen() {
  const { profile } = useSession();
  const isAdmin = profile?.role === 'administrativo';
  const showCitizen = !profile || profile.role === 'ciudadano' || isAdmin;
  const showOperative = profile?.role === 'conductor' || isAdmin;

  return <AppScreen title="Centro de Ayuda" subtitle="Pillcomarca · EcoPillco" back={false}>
    <View style={styles.topRow}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text type="subtitle">Tutoriales y guías rápidas</Text>
        <Text type="small" themeColor="textSecondary">
          Aprende a usar EcoPillco paso a paso. Las guías se adaptan a tu rol en la app.
        </Text>
      </View>
      <Badge tone="green" dot>{profile?.name || 'Vecino'}</Badge>
    </View>

    {showCitizen ? <>
      <SectionTitle action={<Badge tone="gray">{CITIZEN_GUIDES.length} guías</Badge>}>
        Guías para vecinos y ciudadanos
      </SectionTitle>
      {CITIZEN_GUIDES.map((guide) => <GuideCard key={guide.id} guide={guide} />)}
    </> : null}

    {showOperative ? <>
      <SectionTitle action={<Badge tone="gray">{OPERATIVE_GUIDES.length} guías</Badge>}>
        Guías para personal operativo y conductores
      </SectionTitle>
      {OPERATIVE_GUIDES.map((guide) => <GuideCard key={guide.id} guide={guide} />)}
    </> : null}

    <Notice>
      ¿Necesitas soporte adicional? Contacta a la Municipalidad Distrital de Pillcomarca o escribe al equipo administrativo desde la sección de avisos.
    </Notice>
  </AppScreen>;
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 },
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
});

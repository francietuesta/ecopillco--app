import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { ActionTile, AppScreen, Card, CitizenNav, HeroCard, SectionTitle } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { UI } from '@/constants/theme';

const services: { icon: string; title: string; desc: string; href: Href }[] = [
  { icon: '🎓', title: 'Cómo funciona la app', desc: 'Recorre cada sección paso a paso', href: { pathname: '/citizen-tour', params: { replay: '1' } } },
  { icon: '📚', title: 'Tutoriales', desc: 'Hábitos para cuidar tu barrio', href: '/tutorials' },
  { icon: '🗺️', title: 'Mapa en vivo', desc: 'Sigue el camión en calles o satélite', href: '/citizen-live-map' },
  { icon: '🗓️', title: 'Cronograma distrital', desc: 'Días y horas de paso por tu zona', href: '/schedule' },
  { icon: '🔔', title: 'Avisos del servicio', desc: 'Horarios, alertas y campañas', href: '/notifications' },
  { icon: '⚠️', title: 'Incidentes de recolección', desc: 'Reportes del equipo de limpieza', href: '/incidents' as Href },
  { icon: '💡', title: 'Centro de ayuda', desc: 'Guías paso a paso para usar la app', href: '/help-tutorials' },
  { icon: '📍', title: 'Reportar un problema', desc: 'Ayúdanos a mantener limpio el distrito', href: '/alert-residuos' },
  { icon: '🏗️', title: 'Obras del distrito', desc: 'Conoce los proyectos de Pillcomarca', href: '/works' },
  { icon: '⭐', title: 'Calificar el servicio', desc: 'Cuéntanos cómo podemos mejorar', href: '/rating' },
];

export default function ServicesScreen() {
  return <AppScreen title="Servicios" subtitle="Todo el distrito, a un toque" footer={<CitizenNav active="Servicios" />}>
    <NoticeBanner location="servicios" />
    <HeroCard>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.heroTag}>PORTAL CIUDADANO</Text>
          <Text style={styles.heroTitle}>Hagamos una{'\n'}mejor ciudad.</Text>
          <Text style={styles.heroText}>Consulta, participa y contribuye al cuidado de tu comunidad.</Text>
        </View>
        <Text style={styles.heroEmoji}>🌎</Text>
      </View>
    </HeroCard>

    <SectionTitle>¿Qué necesitas hacer?</SectionTitle>
    <View style={styles.grid}>
      {services.map((item) => <ActionTile key={item.title} icon={item.icon} title={item.title} detail={item.desc}
        onPress={() => router.push(item.href)} />)}
    </View>

    <Card style={styles.note}>
      <Text style={styles.noteIcon}>💡</Text>
      <View style={{ flex: 1, gap: 3 }}>
        <Text type="smallBold">Todo en un solo lugar</Text>
        <Text type="small" themeColor="textSecondary">Consulta tus horarios, reporta un punto crítico y califica el servicio sin salir de la app.</Text>
      </View>
    </Card>

    <Text type="small" style={styles.footer}>EcoPillco · Pillco Marca</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTag: { color: 'rgba(255,255,255,0.8)', fontSize: 9.5, lineHeight: 14, fontWeight: '800', letterSpacing: 1.2 },
  heroTitle: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.6 },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  heroEmoji: { fontSize: 44, lineHeight: 54 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.tint, borderColor: UI.tintStrong },
  noteIcon: { fontSize: 24, lineHeight: 30 },
  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, letterSpacing: 0.4, marginTop: 2 },
});

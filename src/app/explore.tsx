import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Card, CitizenNav } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';

const services: { icon: string; title: string; desc: string; href: Href }[] = [
  { icon: '◷', title: 'Horarios de recolección', desc: 'Días y horas de paso por tu zona', href: '/schedule' },
  { icon: '⚑', title: 'Reportar un problema', desc: 'Ayúdanos a mantener limpio el distrito', href: '/citizen-map' },
  { icon: '▦', title: 'Obras municipales', desc: 'Conoce los proyectos de Pillcomarca', href: '/works' },
  { icon: '☆', title: 'Calificar el servicio', desc: 'Cuéntanos cómo podemos mejorar', href: '/rating' },
];
export default function ServicesScreen() {
  return <AppScreen title="Servicios" subtitle="Tu municipalidad, a un toque" back={false} footer={<CitizenNav active="Servicios" />}>
    <Card style={{ backgroundColor: UI.tint }}><Text type="title">Hagamos una{ '\n' }mejor ciudad.</Text><Text type="small" themeColor="textSecondary">Consulta, participa y contribuye al cuidado de tu comunidad.</Text></Card>
    {services.map((item) => <Pressable key={item.title} accessibilityRole="button" onPress={() => router.push(item.href)}>
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ fontSize: 28, color: UI.primary }}>{item.icon}</Text>
        <View style={{ flex: 1, gap: 4 }}><Text type="smallBold">{item.title}</Text><Text type="small" themeColor="textSecondary">{item.desc}</Text></View><Text style={{ color: UI.primary }}>→</Text>
      </Card></Pressable>)}
  </AppScreen>;
}

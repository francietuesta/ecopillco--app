import { View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES } from '@/lib/georeferencing';

export default function ScheduleScreen() {
  return <AppScreen title="Horarios de recojo" subtitle="Encuentra el horario de tu zona">
    <Notice>Horarios simulados del Módulo 1. No son un cronograma oficial de la municipalidad.</Notice>
    {DEMO_ROUTES.map((item) => <Card key={item.id}>
      <Badge>{item.name} · {item.truck}</Badge><Text type="subtitle">{item.sector}</Text>
      <Text type="small" themeColor="textSecondary">{item.streets}</Text>
      <View style={{ height: 1, backgroundColor: UI.border }} />
      <Text type="smallBold">◷  {item.schedule}</Text><Text type="small" themeColor="textSecondary">{item.days}</Text><Badge tone="gray">Recolección simulada</Badge>
    </Card>)}
    <Text type="small" themeColor="textSecondary">Cronograma de referencia. Revisa los avisos municipales ante feriados o cambios del servicio.</Text>
  </AppScreen>;
}

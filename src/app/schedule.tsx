import { View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';

const schedule = [
  { zona: 'Pillcomarca Centro', dias: 'Lunes · Miércoles · Viernes', hora: '08:00 a. m. – 12:00 p. m.', tipo: 'Orgánicos e inorgánicos' },
  { zona: 'Zona Norte', dias: 'Martes · Jueves · Sábado', hora: '09:00 a. m. – 01:00 p. m.', tipo: 'Reciclaje selectivo', detail: 'Kotosh / Paucarbamba' },
  { zona: 'Zona Sur', dias: 'Lunes · Jueves', hora: '02:00 p. m. – 05:00 p. m.', tipo: 'Residuos generales', detail: 'Marabamba' },
];
export default function ScheduleScreen() {
  return <AppScreen title="Horarios de recojo" subtitle="Encuentra el horario de tu zona">
    <Notice>Separa tus residuos y sácalos poco antes del horario de recolección.</Notice>
    {schedule.map((item, i) => <Card key={item.zona}>
      <Badge>Zona {String(i + 1).padStart(2, '0')}</Badge><Text type="subtitle">{item.zona}</Text>
      {item.detail && <Text type="small" themeColor="textSecondary">{item.detail}</Text>}
      <View style={{ height: 1, backgroundColor: UI.border }} />
      <Text type="smallBold">◷  {item.hora}</Text><Text type="small" themeColor="textSecondary">{item.dias}</Text><Badge tone="gray">{item.tipo}</Badge>
    </Card>)}
    <Text type="small" themeColor="textSecondary">Cronograma de referencia. Revisa los avisos municipales ante feriados o cambios del servicio.</Text>
  </AppScreen>;
}

import { useState } from 'react';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Chips, CitizenNav } from '@/components/ui/app-ui';

const news = [
  { id: 1, title: 'Nueva planta de valorización de residuos orgánicos', category: 'Noticias', description: 'El municipio inaugura una planta procesadora de compost para transformar residuos domiciliarios en abono para los parques.', date: '15 may 2026' },
  { id: 2, title: '¡Juntos mantenemos Pillcomarca limpio y verde!', category: 'Campañas', description: 'Participa en la jornada vecinal de recolección de botellas plásticas y cartón. Una pequeña acción hace una gran diferencia.', date: '12 may 2026' },
  { id: 3, title: 'Horario especial por feriado patronal', category: 'Avisos', description: 'El servicio de recolección nocturna se adelantará a las 18:00 horas durante los días festivos.', date: '10 may 2026' },
  { id: 4, title: 'Aprende a separar tus residuos en casa', category: 'Noticias', description: 'Talleres gratuitos para juntas vecinales sobre residuos orgánicos, reciclables y no aprovechables.', date: '05 may 2026' },
];
export default function NewsScreen() {
  const [filter, setFilter] = useState('Todas');
  return <AppScreen title="Tu comunidad" subtitle="Novedades de Pillcomarca" back={false} footer={<CitizenNav active="Novedades" />}>
    <Text type="title">Lo que pasa{ '\n' }en tu distrito.</Text>
    <Chips values={['Todas', 'Noticias', 'Campañas', 'Avisos']} value={filter} onChange={setFilter} />
    {news.filter((n) => filter === 'Todas' || n.category === filter).map((item) => <Card key={item.id}>
      <Badge tone={item.category === 'Avisos' ? 'amber' : item.category === 'Campañas' ? 'blue' : 'green'}>{item.category}</Badge>
      <Text type="subtitle">{item.title}</Text><Text type="small" themeColor="textSecondary">{item.description}</Text>
      <Text type="small" themeColor="textSecondary">{item.date} · Municipalidad de Pillcomarca</Text>
    </Card>)}
  </AppScreen>;
}

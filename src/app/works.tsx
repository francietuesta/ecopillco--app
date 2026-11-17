import { useState } from 'react';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Chips, EmptyState, Field } from '@/components/ui/app-ui';

const works = [
  { id: 1, title: 'Pavimentación de Av. Los Laureles', category: 'Pistas y veredas', description: 'Renovación de pistas, badenes y veredas peatonales para mejorar la accesibilidad.', location: 'Sector 3, Pillcomarca', date: 'Mayo 2026' },
  { id: 2, title: 'Parque Ecológico San Juan', category: 'Parques', description: 'Nuevas áreas verdes, árboles nativos y tachos para la separación de residuos.', location: 'Urbanización Las Palmeras', date: 'Abril 2026' },
  { id: 3, title: 'Planta de Valorización de Residuos Orgánicos', category: 'Limpieza', description: 'Una nueva planta para el procesamiento de compost y abono municipal.', location: 'Zona Industrial Pillco', date: 'Marzo 2026' },
  { id: 4, title: 'Mantenimiento vial Jr. Huánuco', category: 'Pistas y veredas', description: 'Bacheo y señalización para la seguridad de vecinos y transporte público.', location: 'Centro de Pillcomarca', date: 'Febrero 2026' },
];
export default function WorksScreen() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todas');
  const visible = works.filter((w) => (filter === 'Todas' || w.category === filter) && `${w.title} ${w.location} ${w.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <AppScreen title="Obras municipales" subtitle="Un distrito que sigue avanzando">
    <Field label="Encuentra una obra" placeholder="Buscar por nombre o zona…" value={search} onChangeText={setSearch} />
    <Chips values={['Todas', 'Pistas y veredas', 'Parques', 'Limpieza']} value={filter} onChange={setFilter} />
    <Text type="small" themeColor="textSecondary">{visible.length} proyectos encontrados</Text>
    {visible.length ? visible.map((item) => <Card key={item.id}>
      <Badge>{item.category}</Badge><Text type="subtitle">{item.title}</Text><Text type="small" themeColor="textSecondary">{item.description}</Text>
      <Text type="smallBold">⌖  {item.location}</Text><Text type="small" themeColor="textSecondary">{item.date}</Text>
    </Card>) : <EmptyState title="Sin resultados" description="Prueba con otro nombre, zona o categoría." />}
  </AppScreen>;
}

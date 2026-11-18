import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Chips, EmptyState, SearchBar, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';

const works = [
  { id: 1, title: 'Pavimentación de Av. Los Laureles', category: 'Pistas y veredas', description: 'Renovación de pistas, badenes y veredas peatonales para mejorar la accesibilidad.', location: 'Sector 3, Pillcomarca', date: 'Mayo 2026' },
  { id: 2, title: 'Parque Ecológico San Juan', category: 'Parques', description: 'Nuevas áreas verdes, árboles nativos y tachos para la separación de residuos.', location: 'Urbanización Las Palmeras', date: 'Abril 2026' },
  { id: 3, title: 'Planta de Valorización de Residuos Orgánicos', category: 'Limpieza', description: 'Una nueva planta para el procesamiento de compost y abono municipal.', location: 'Zona Industrial Pillco', date: 'Marzo 2026' },
  { id: 4, title: 'Mantenimiento vial Jr. Huánuco', category: 'Pistas y veredas', description: 'Bacheo y señalización para la seguridad de vecinos y transporte público.', location: 'Centro de Pillcomarca', date: 'Febrero 2026' },
];

const categoryMeta: Record<string, { icon: string; tint: string }> = {
  'Pistas y veredas': { icon: '🛣️', tint: '#FEF6E7' },
  Parques: { icon: '🌳', tint: '#E9F7EE' },
  Limpieza: { icon: '♻️', tint: '#EAF3FA' },
};

export default function WorksScreen() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Todas');
  const visible = works.filter((w) => (filter === 'Todas' || w.category === filter)
    && `${w.title} ${w.location} ${w.description}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <AppScreen title="Obras municipales" subtitle="Un distrito que sigue avanzando">
    <SearchBar value={search} onChangeText={setSearch} placeholder="Buscar por nombre o zona" />
    <Chips values={['Todas', 'Pistas y veredas', 'Parques', 'Limpieza']} value={filter} onChange={setFilter} />
    <SectionTitle action={<Badge tone="gray" dot>{visible.length} proyecto(s)</Badge>}>Obras en tu distrito</SectionTitle>

    {visible.length ? visible.map((item) => {
      const meta = categoryMeta[item.category] ?? { icon: '🏗️', tint: UI.tint };
      return <Card key={item.id}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: meta.tint }]}><Text style={styles.iconText}>{meta.icon}</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <Badge>{item.category}</Badge>
            <Text type="subtitle" style={styles.title}>{item.title}</Text>
          </View>
        </View>
        <Text type="small" themeColor="textSecondary">{item.description}</Text>
        <View style={styles.detailRow}>
          <View style={styles.detailItem}>
            <Text style={styles.detailIcon}>📍</Text>
            <Text type="smallBold" style={{ flex: 1 }} numberOfLines={1}>{item.location}</Text>
          </View>
          <View style={styles.detailItem}>
            <Text style={styles.detailIcon}>📅</Text>
            <Text type="small" themeColor="textSecondary">{item.date}</Text>
          </View>
        </View>
      </Card>;
    }) : <EmptyState title="Sin resultados" description="Prueba con otro nombre, zona o categoría." icon="🔎" />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 23, lineHeight: 29 },
  title: { fontSize: 16.5, lineHeight: 22 },
  detailRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.input, borderRadius: 999, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 10, paddingVertical: 6 },
  detailIcon: { fontSize: 12, lineHeight: 17 },
});

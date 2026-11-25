import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Chips, CitizenNav, EmptyState, HeroCard } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { UI } from '@/constants/theme';

const news = [
  { id: 1, title: 'Nueva planta de valorización de residuos orgánicos', category: 'Noticias', description: 'El municipio inaugura una planta procesadora de compost para transformar residuos domiciliarios en abono para los parques.', date: '15 may 2026' },
  { id: 2, title: '¡Juntos mantenemos Pillcomarca limpio y verde!', category: 'Campañas', description: 'Participa en la jornada vecinal de recolección de botellas plásticas y cartón. Una pequeña acción hace una gran diferencia.', date: '12 may 2026' },
  { id: 3, title: 'Horario especial por feriado patronal', category: 'Avisos', description: 'El servicio de recolección nocturna se adelantará a las 18:00 horas durante los días festivos.', date: '10 may 2026' },
  { id: 4, title: 'Aprende a separar tus residuos en casa', category: 'Noticias', description: 'Talleres gratuitos para juntas vecinales sobre residuos orgánicos, reciclables y no aprovechables.', date: '05 may 2026' },
];

const categoryMeta: Record<string, { icon: string; tint: string; tone: 'green' | 'blue' | 'amber' }> = {
  Noticias: { icon: '📰', tint: '#E9F1FE', tone: 'blue' },
  Campañas: { icon: '🌿', tint: UI.tint, tone: 'green' },
  Avisos: { icon: '📢', tint: '#FEF0DE', tone: 'amber' },
};

export default function NewsScreen() {
  const [filter, setFilter] = useState('Todas');
  const visible = news.filter((n) => filter === 'Todas' || n.category === filter);
  return <AppScreen title="Novedades" subtitle="Tu comunidad, al día" footer={<CitizenNav active="Novedades" />}>
    <NoticeBanner location="novedades" />
    <HeroCard>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.heroTag}>MUNICIPALIDAD DE PILLCOMARCA</Text>
          <Text style={styles.heroTitle}>Lo que pasa{'\n'}en tu distrito.</Text>
          <Text style={styles.heroText}>Avisos, campañas y noticias para cuidar juntos tu ciudad.</Text>
        </View>
        <Text style={styles.heroEmoji}>📰</Text>
      </View>
    </HeroCard>

    <Chips values={['Todas', 'Noticias', 'Campañas', 'Avisos']} value={filter} onChange={setFilter} />

    {visible.length ? visible.map((item) => {
      const meta = categoryMeta[item.category];
      return <Card key={item.id} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={[styles.icon, { backgroundColor: meta.tint }]}><Text style={styles.iconText}>{meta.icon}</Text></View>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={styles.metaRow}>
              <Badge tone={meta.tone}>{item.category}</Badge>
              <Text style={styles.date}>{item.date}</Text>
            </View>
            <Text type="subtitle" style={styles.title}>{item.title}</Text>
          </View>
        </View>
        <Text type="small" themeColor="textSecondary">{item.description}</Text>
        <View style={styles.byline}>
          <Text style={styles.bylineDot}>●</Text>
          <Text style={styles.bylineText}>Municipalidad de Pillcomarca</Text>
        </View>
      </Card>;
    }) : <EmptyState title="Sin novedades por ahora" description="No hay publicaciones en esta categoría. Prueba con otro filtro." />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTag: { color: 'rgba(255,255,255,0.8)', fontSize: 9.5, lineHeight: 14, fontWeight: '800', letterSpacing: 1.1 },
  heroTitle: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.6 },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  heroEmoji: { fontSize: 42, lineHeight: 52 },
  card: { gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 23, lineHeight: 29 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  date: { color: '#8A9CB3', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  title: { fontSize: 16.5, lineHeight: 22 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bylineDot: { color: UI.primary, fontSize: 7, lineHeight: 11 },
  bylineText: { color: UI.muted, fontSize: 11, lineHeight: 16, fontWeight: '600' },
});

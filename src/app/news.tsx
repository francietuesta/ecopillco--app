import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, CitizenNav, EmptyState, HeroCard, Notice } from '@/components/ui/app-ui';
import { NoticeBanner } from '@/components/ui/notice-banner';
import { UI } from '@/constants/theme';
import {
  NEWS_CATEGORIES, formatNewsDate, isNewsLive, loadNews, newsCategoryMeta,
  type NewsPost,
} from '@/lib/news';

const FILTERS = ['Todas', ...NEWS_CATEGORIES.map((item) => item.id)];

export default function NewsScreen() {
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('Todas');

  useEffect(() => {
    let active = true;
    void loadNews()
      .then((result) => { if (active) setPosts(result.posts); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const published = posts.filter((item) => isNewsLive(item));
  const visible = published.filter((item) => filter === 'Todas' || item.category === filter);

  return <AppScreen title="Novedades" subtitle="Tu comunidad, al día" footer={<CitizenNav active="Novedades" />}>
    <NoticeBanner location="novedades" />
    <HeroCard>
      <View style={styles.heroRow}>
        <View style={{ flex: 1, gap: 5 }}>
          <Text style={styles.heroTag}>INFORMACIÓN DEL DISTRITO</Text>
          <Text style={styles.heroTitle}>Lo que pasa{'\n'}en tu distrito.</Text>
          <Text style={styles.heroText}>Avisos, campañas y noticias para cuidar juntos tu ciudad.</Text>
        </View>
        <Text style={styles.heroEmoji}>📰</Text>
      </View>
    </HeroCard>

    <Chips values={FILTERS} value={filter} onChange={setFilter} />

    {loading ? <ActivityIndicator color={UI.primary} accessibilityLabel="Cargando novedades" /> : null}

    {!loading && failed && !published.length ? <Notice error>
      No pudimos cargar las novedades. Revisa tu conexión e inténtalo otra vez.
    </Notice> : null}

    {!loading && visible.length ? visible.map((item) => {
      const meta = newsCategoryMeta(item.category);
      return <Card key={item.id} style={styles.card}>
        {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.banner}
          accessibilityLabel={`Imagen de la novedad: ${item.title}`} resizeMode="cover" /> : null}
        <View style={styles.cardTop}>
          <View style={[styles.icon, { backgroundColor: meta.tint }]}><Text style={styles.iconText}>{meta.icon}</Text></View>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={styles.metaRow}>
              <Badge tone={meta.tone}>{item.category}</Badge>
              <Text style={styles.date}>{formatNewsDate(item.publishedAt)}</Text>
            </View>
            <Text type="subtitle" style={styles.title}>{item.title}</Text>
          </View>
        </View>
        <Text type="small" themeColor="textSecondary">{item.description}</Text>
        <View style={styles.byline}>
          <Text style={styles.bylineDot}>●</Text>
          <Text style={styles.bylineText}>Información del distrito</Text>
        </View>
      </Card>;
    }) : null}

    {!loading && !visible.length ? <EmptyState title="Sin novedades por ahora"
      description={failed
        ? 'No pudimos conectarnos. Pulsa «Actualizar novedades» para volver a intentarlo.'
        : 'El municipio todavía no publicó novedades en esta categoría. Prueba con otro filtro.'} /> : null}

    {!loading ? <AppButton secondary title="Actualizar novedades" onPress={() => {
      setLoading(true);
      setFailed(false);
      setReloadKey((value) => value + 1);
    }} /> : null}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroTag: { color: 'rgba(255,255,255,0.8)', fontSize: 9.5, lineHeight: 14, fontWeight: '800', letterSpacing: 1.1 },
  heroTitle: { color: '#FFFFFF', fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.6 },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, lineHeight: 18 },
  heroEmoji: { fontSize: 42, lineHeight: 52 },
  card: { gap: 12 },
  banner: { width: '100%', height: 160, borderRadius: 14, backgroundColor: '#E6EBF3' },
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

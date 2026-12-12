import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import {
  AppButton, Badge, Card, Chips, EmptyState, Notice, SearchBar, SectionTitle, Stat,
} from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

type Rating = {
  id: string;
  estrellas: number;
  comentario: string | null;
  nombre: string | null;
  usuario_id: string | null;
  created_at: string;
};

const STAR_FILTERS = ['Todas', '5 estrellas', '4 estrellas', '3 estrellas', '2 estrellas', '1 estrella'];

function stars(value: number) {
  return '★'.repeat(value) + '☆'.repeat(5 - value);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase();
}

async function fetchRatings(): Promise<Rating[]> {
  const { data, error } = await supabase
    .from('calificaciones')
    .select('id, estrellas, comentario, nombre, usuario_id, created_at')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data || []).map((row) => ({
    id: String(row.id),
    estrellas: Number(row.estrellas) || 0,
    comentario: row.comentario ? String(row.comentario) : null,
    nombre: row.nombre ? String(row.nombre) : null,
    usuario_id: row.usuario_id ? String(row.usuario_id) : null,
    created_at: String(row.created_at || ''),
  }));
}

/** Panel de calificaciones del servicio de recolección (1 a 5 estrellas). */
export function RatingsManager() {
  const [items, setItems] = useState<Rating[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('Todas');
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchRatings()
      .then((rows) => { if (active) { setItems(rows); setError(''); } })
      .catch((caught) => {
        if (!active) return;
        setItems([]);
        setError(caught instanceof Error && caught.message
          ? `No pudimos cargar las calificaciones: ${caught.message}`
          : 'No pudimos cargar las calificaciones.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);

  useEffect(() => {
    const channel = supabase
      .channel('calificaciones-panel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calificaciones' }, () => {
        setVersion((value) => value + 1);
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  const total = items.length;
  const average = total ? items.reduce((sum, item) => sum + item.estrellas, 0) / total : 0;
  const distribution = [5, 4, 3, 2, 1].map((value) => ({
    value,
    count: items.filter((item) => item.estrellas === value).length,
  }));
  const maxCount = Math.max(1, ...distribution.map((item) => item.count));

  const visible = useMemo(() => {
    const starFilter = filter === 'Todas' ? 0 : Number(filter.charAt(0));
    const text = normalize(query.trim());
    return items.filter((item) => {
      if (starFilter && item.estrellas !== starFilter) return false;
      if (!text) return true;
      return normalize([item.comentario || '', item.nombre || '', formatDate(item.created_at)].join(' ')).includes(text);
    });
  }, [items, filter, query]);

  return <View style={styles.wrap}>
    <View style={styles.head}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Badge tone="green" dot>Opinión de los vecinos</Badge>
        <Text type="subtitle">Calificaciones del servicio</Text>
        <Text type="small" themeColor="textSecondary">
          Cada valoración enviada desde «Tu opinión cuenta» en la app del ciudadano aparece aquí.
        </Text>
      </View>
      <AppButton compact variant="secondary" title="Actualizar" loading={loading}
        onPress={() => { setLoading(true); setVersion((value) => value + 1); }} />
    </View>

    {error ? <Notice error>{error}</Notice> : null}

    <View style={styles.grid}>
      <Stat value={average ? average.toFixed(1) : '0.0'} label="promedio de 5" icon="⭐" />
      <Stat value={total} label="calificaciones" icon="📝" />
      <Stat value={distribution[0].count} label="de 5 estrellas" icon="🏅" />
      <Stat value={distribution[4].count} label="de 1 estrella" icon="⚠️" />
    </View>

    <Card>
      <Text type="smallBold" style={{ marginBottom: 8 }}>Distribución</Text>
      {distribution.map((item) => <View key={item.value} style={styles.barRow}>
        <Text style={styles.barLabel}>{item.value} ★</Text>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round((item.count / maxCount) * 100)}%` }]} />
        </View>
        <Text style={styles.barCount}>{item.count}</Text>
      </View>)}
    </Card>

    <Chips values={STAR_FILTERS} value={filter} onChange={setFilter} />
    <SearchBar value={query} onChangeText={setQuery} placeholder="Buscar por comentario o vecino" />

    <SectionTitle action={<Badge tone="gray">{visible.length} de {total}</Badge>}>Opiniones recibidas</SectionTitle>

    {loading ? <ActivityIndicator color={UI.primary} /> : null}

    {!loading && !visible.length ? <EmptyState
      title="Sin calificaciones todavía"
      description="Cuando los vecinos califiquen la recolección desde su app, aparecerán aquí." /> : null}

    {!loading && visible.map((item) => <Card key={item.id} style={styles.item}>
      <View style={styles.itemHead}>
        <View style={styles.starBox}><Text style={styles.starText}>{stars(item.estrellas)}</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text type="smallBold" numberOfLines={1}>{item.nombre || 'Vecino de Pillcomarca'}</Text>
          <Text type="small" themeColor="textSecondary">{formatDate(item.created_at)}</Text>
        </View>
        <Badge tone={item.estrellas >= 4 ? 'green' : item.estrellas === 3 ? 'amber' : 'blue'}>
          {item.estrellas}/5
        </Badge>
      </View>
      <Text type="small" style={item.comentario ? undefined : { color: UI.muted }}>
        {item.comentario || 'Sin comentario.'}
      </Text>
    </Card>)}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  barLabel: { width: 34, fontSize: 11, fontWeight: '700', color: UI.muted },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: UI.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#F28A1E' },
  barCount: { width: 28, textAlign: 'right', fontSize: 11, fontWeight: '700' },
  item: { gap: 8 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  starBox: { backgroundColor: '#FEF0DE', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 },
  starText: { color: '#F28A1E', fontSize: 12, letterSpacing: 1 },
});

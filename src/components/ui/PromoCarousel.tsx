import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { cardShadow, UI } from '@/constants/theme';

export type PromoItem = {
  id: number;
  title: string;
  image: any;
  href?: string;
};

type Props = {
  items: PromoItem[];
};

export const PromoCarousel = ({ items }: Props) => {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width - 32, 240), 520);

  if (!items.length) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardWidth + 12}
      decelerationRate="fast"
      contentContainerStyle={styles.row}
    >
      {items.map((item) => (
        <View key={item.id} style={[styles.card, { width: cardWidth }]}>
          <Image source={item.image} style={styles.image} resizeMode="cover" />
          <View style={styles.overlay}>
            <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  row: {
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  card: {
    height: 170,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: UI.tintStrong,
    ...cardShadow,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(5,94,47,0.78)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },
});

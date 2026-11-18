import { View, StyleSheet } from 'react-native';
import { Image } from 'expo-image';

type Props = {
  items: { id: number; title: string; image: any; href: string }[];
};

export const PromoCarousel = ({ items }: Props) => {
  return (
    <View style={styles.wrapper}>
      {items.map((item) => (
        <View key={item.id} style={styles.card}>
          <Image source={item.image} style={styles.image} />
          <View style={styles.overlay}>
            <Text style={styles.title}>{item.title}</Text>
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    height: 180,
    marginHorizontal: 16,
    marginTop: 8,
  },
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFF',
    ... {
      shadowColor: '#0C3A23',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.07,
      shadowRadius: 18,
      elevation: 3,
    },
  },
  image: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 8,
    padding: 8,
  },
  title: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
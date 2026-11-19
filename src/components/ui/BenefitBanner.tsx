import { View, Image, Text, Pressable, StyleSheet } from 'react-native';
import { UI, softShadow } from '@/constants/theme';

type Props = {
  title: string;
  subtitle?: string;
  image: any; // require('./path/to/image.png')
  onPress?: () => void;
};

export const BenefitBanner = ({ title, subtitle, image, onPress }: Props) => (
  <View style={styles.container}>
    <Image source={image} style={styles.image} resizeMode="cover" />
    <View style={styles.textContainer}>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
    {onPress && (
      <Pressable
        style={styles.cta}
        onPress={onPress}
        android_ripple={{ color: UI.primaryDark }}
      >
        <Text style={styles.ctaText}>Ver detalle →</Text>
      </Pressable>
    )}
  </View>
);

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: UI.background,
    ...softShadow,
  },
  image: {
    width: '100%',
    height: 180,
  },
  textContainer: {
    padding: 12,
  },
  title: {
    color: UI.ink,
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 22,
  },
  subtitle: {
    color: UI.muted,
    fontSize: 13,
    lineHeight: 16,
    marginTop: 4,
  },
  cta: {
    backgroundColor: UI.primary,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 12,
    borderRadius: 999,
  },
  ctaText: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
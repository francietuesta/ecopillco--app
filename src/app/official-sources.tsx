import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Notice, SectionTitle } from '@/components/ui/app-ui';
import { OFFICIAL_SOURCES, OFFICIAL_SOURCES_URL } from '@/constants/official-sources';
import { UI } from '@/constants/theme';

/**
 * Fuentes oficiales de la información pública que muestra EcoPillco.
 *
 * Google Play exige este enlace para contrastar los datos de una entidad
 * pública. La ruta es pública (no pide sesión) para que cualquiera pueda
 * verificarla desde la tienda o desde la web.
 */
export default function OfficialSourcesScreen() {
  const open = (url: string) => { void Linking.openURL(url).catch(() => undefined); };

  return <AppScreen title="Fuentes oficiales" subtitle="Información pública del distrito">
    <Card style={styles.hero}>
      <View style={styles.heroHead}>
        <View style={styles.heroIcon}><Text style={styles.heroEmoji}>🏛️</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="subtitle">Información verificable</Text>
          <Text type="small" themeColor="textSecondary">
            EcoPillco es una aplicación independiente de consulta y reporte sobre los residuos sólidos del distrito de Pillco Marca (Huánuco, Perú). No está afiliada ni representa a la Municipalidad Distrital de Pillco Marca.
          </Text>
        </View>
      </View>
      <Text type="small" themeColor="textSecondary">
        Los avisos, el cronograma, las obras y los horarios del servicio se basan en información pública del distrito. Puedes contrastarlos en los canales oficiales del Estado que aparecen abajo.
      </Text>
      <Badge tone="green" dot>Enlace oficial: {OFFICIAL_SOURCES_URL}</Badge>
      <Pressable accessibilityRole="link" accessibilityLabel="Abrir la ficha oficial de la municipalidad en gob.pe"
        onPress={() => open(OFFICIAL_SOURCES_URL)}
        style={({ pressed }) => [styles.primaryLink, pressed && styles.pressed]}>
        <Text style={styles.primaryIcon}>🌐</Text>
        <Text type="smallBold" style={styles.primaryText}>Abrir munipillcomarca en gob.pe</Text>
        <Text style={styles.primaryArrow}>›</Text>
      </Pressable>
    </Card>

    <SectionTitle>Canales oficiales del Estado</SectionTitle>
    {OFFICIAL_SOURCES.map((source) => <Pressable key={source.url} accessibilityRole="link"
      accessibilityLabel={`Abrir ${source.title}`}
      onPress={() => open(source.url)}
      style={({ pressed }) => [styles.source, pressed && styles.pressed]}>
      <View style={styles.sourceIcon}><Text style={styles.sourceEmoji}>{source.icon}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold">{source.title}</Text>
        <Text type="small" themeColor="textSecondary">{source.detail}</Text>
        <Text style={styles.sourceUrl} numberOfLines={1}>{source.url}</Text>
      </View>
      <Text style={styles.sourceArrow}>›</Text>
    </Pressable>)}

    <Notice>
      EcoPillco no reemplaza los canales oficiales. Para trámites, documentos, reclamos formales o información legal, usa el portal de la Municipalidad Distrital de Pillco Marca.
    </Notice>

    <Text type="small" style={styles.footer}>EcoPillco · Pillco Marca</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { gap: 12 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 26, lineHeight: 32 },

  primaryLink: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: UI.tint, borderRadius: 14, borderWidth: 1, borderColor: UI.tintStrong, padding: 12 },
  primaryIcon: { fontSize: 16, lineHeight: 22 },
  primaryText: { flex: 1, minWidth: 0 },
  primaryArrow: { fontSize: 20, lineHeight: 24, color: UI.muted, fontWeight: '800' },

  source: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.surface, borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 12 },
  sourceIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.input, alignItems: 'center', justifyContent: 'center' },
  sourceEmoji: { fontSize: 17, lineHeight: 23 },
  sourceUrl: { color: UI.blue, fontSize: 10.5, lineHeight: 15, fontWeight: '600' },
  sourceArrow: { fontSize: 20, lineHeight: 24, color: UI.muted, fontWeight: '800' },

  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, lineHeight: 15, letterSpacing: 0.3, marginTop: 2 },
  pressed: { opacity: 0.7 },
});

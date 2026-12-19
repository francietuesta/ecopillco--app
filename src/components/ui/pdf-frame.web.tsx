import { StyleSheet, View } from 'react-native';

/** Visor de PDF en web: el navegador renderiza el archivo dentro de un iframe. */
export function PdfFrame({ url, title }: { url: string; title?: string }) {
  const source = `${url.split('#')[0]}#view=FitH`;
  return <View style={styles.wrap}>
    <iframe src={source} title={title || 'Documento PDF'}
      style={{ width: '100%', height: '100%', border: 0, backgroundColor: '#FFFFFF', display: 'block' }} />
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#FFFFFF' },
});

import { Component, type ErrorInfo, type PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

/**
 * Pantalla de error de último recurso. No usa componentes del tema ni módulos
 * de la app: si el fallo ocurre en el arranque, este bloque igual se dibuja y
 * permite ver el mensaje en el teléfono.
 */

type State = { error: Error | null };

export class AppErrorBoundary extends Component<PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[EcoPillco · pantalla]', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const detail = `${error.name}: ${error.message}\n\n${(error.stack || '').split('\n').slice(0, 8).join('\n')}`;

    return <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.icon}><Text style={styles.iconText}>♻</Text></View>
        <Text style={styles.title}>No pudimos abrir EcoPillco</Text>
        <Text style={styles.subtitle}>
          Ocurrió un error al iniciar la app. Envía el detalle de abajo al equipo para corregirlo.
        </Text>
        <View style={styles.detailBox}>
          <Text selectable style={styles.detail}>{detail}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => this.setState({ error: null })}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Reintentar</Text>
        </Pressable>
      </ScrollView>
    </View>;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F7FC' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14 },
  icon: { width: 64, height: 64, borderRadius: 20, backgroundColor: '#0F62D6', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  iconText: { color: '#FFFFFF', fontSize: 32, lineHeight: 40 },
  title: { color: '#0F2137', fontSize: 22, lineHeight: 28, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#64748B', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  detailBox: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DFE8F4', borderRadius: 14, padding: 14 },
  detail: { color: '#7F1D1D', fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },
  button: { minHeight: 50, borderRadius: 14, backgroundColor: '#0F62D6', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  pressed: { opacity: 0.85 },
});

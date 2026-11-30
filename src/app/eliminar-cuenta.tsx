import { Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Notice } from '@/components/ui/app-ui';
import { PRIVACY_EMAIL, deletionMailto } from '@/constants/contact';
import { UI } from '@/constants/theme';

/**
 * Página pública de eliminación de cuenta y datos.
 *
 * Google Play exige una URL accesible sin iniciar sesión desde la que se pueda
 * solicitar el borrado de la cuenta y de datos concretos. Esta ruta queda fuera
 * de los guards de sesión en `_layout.tsx`, así que se abre sin login en web y
 * en el celular.
 */
export default function DeleteAccountScreen() {
  return <AppScreen title="Eliminar mi cuenta o mis datos" subtitle="EcoPillco · Municipalidad Distrital de Pillcomarca">
    <Card style={styles.hero}>
      <Badge tone="blue" dot>Disponible sin iniciar sesión</Badge>
      <Text type="subtitle">Puedes pedir la eliminación de tu cuenta o de datos concretos</Text>
      <Text type="small" themeColor="textSecondary">
        Eliminamos tu perfil, tu correo y tus datos de acceso. También puedes solicitar
        que borremos tu domicilio, tus reportes o tus fotos sin eliminar tu cuenta.
        Los registros operativos del distrito se conservan sin asociarse a tu nombre,
        salvo que la ley obligue a mantenerlos identificados.
      </Text>
    </Card>

    <Card style={styles.section}>
      <Text type="subtitle">1. Eliminar algunos datos sin borrar tu cuenta</Text>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Domicilio y coordenadas: abre EcoPillco, entra a «Mi domicilio y reportes» y pulsa
        «Quitar mi ubicación». Tu cuenta sigue activa.
      </Text></View>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Reportes, fotos de evidencia, solicitudes de ayuda o datos de contacto: escríbenos
        desde el correo con el que te registraste indicando qué deseas eliminar. Borramos
        o anonimizamos esos datos en un plazo máximo de 15 días hábiles.
      </Text></View>
      <AppButton icon="✉️" title={`Solicitar borrado a ${PRIVACY_EMAIL}`}
        onPress={() => Linking.openURL(deletionMailto()).catch(() => undefined)} />
    </Card>

    <Card style={styles.section}>
      <Text type="subtitle">2. Eliminar toda la cuenta</Text>
      <Text type="small" themeColor="textSecondary">
        Abre EcoPillco, entra al menú ☰ y elige «Mi cuenta». Al final de la pantalla está
        la opción «Eliminar mi cuenta». La baja es inmediata.
      </Text>
      <Text type="small" themeColor="textSecondary">
        Si no puedes entrar a la app, escríbenos desde el correo con el que te registraste.
        Procesamos la solicitud en un plazo máximo de 15 días hábiles y te confirmamos por
        la misma vía.
      </Text>
      <View style={styles.mailRow}>
        <Text style={styles.mailIcon}>📮</Text>
        <Text type="smallBold" style={{ flex: 1 }}>{PRIVACY_EMAIL}</Text>
      </View>
    </Card>

    <Card style={styles.section}>
      <Text type="subtitle">Qué se elimina y qué se conserva</Text>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Se eliminan: nombre, correo, contraseña, domicilio guardado, fotos y datos de la cuenta.
      </Text></View>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Si solicitas borrar un reporte, eliminamos su descripción, coordenadas, fotos y datos
        de contacto asociados.
      </Text></View>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Se conservan sin tu nombre: reportes anonimizados, rutas y registros operativos que
        forman parte del archivo de la municipalidad.
      </Text></View>
      <View style={styles.bulletRow}><View style={styles.dot} /><Text type="small" themeColor="textSecondary" style={styles.bulletText}>
        Si eres conductor y tienes registros operativos, coordinamos la baja por correo para no
        perder el historial del servicio.
      </Text></View>
    </Card>

    <Notice>
      Si solo quieres dejar de usar la app, puedes cerrar sesión sin eliminar tu cuenta. Para
      más detalles revisa la política de privacidad.
    </Notice>

    <AppButton variant="outline" icon="🛡️" title="Ver política de privacidad" onPress={() => router.push('/privacy')} />

    <Text type="small" style={styles.footer}>EcoPillco · Municipalidad Distrital de Pillcomarca</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { gap: 10 },
  section: { gap: 10 },
  mailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.tint, borderWidth: 1, borderColor: UI.tintStrong, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  mailIcon: { fontSize: 16, lineHeight: 22 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: UI.primary, marginTop: 7 },
  bulletText: { flex: 1, minWidth: 0, lineHeight: 21 },
  footer: { textAlign: 'center', color: '#8A9CB3', fontSize: 10, letterSpacing: 0.4, marginTop: 2 },
});

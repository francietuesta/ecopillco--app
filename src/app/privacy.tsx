import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Notice } from '@/components/ui/app-ui';
import { DELETE_ACCOUNT_PATH, PRIVACY_EMAIL, deletionMailto } from '@/constants/contact';
import { OFFICIAL_SOURCES_URL } from '@/constants/official-sources';
import { UI } from '@/constants/theme';

/**
 * Política de privacidad general de EcoPillco.
 *
 * Aplica a los tres perfiles (ciudadano, conductor y administrativo) y también
 * se enlaza desde la pantalla de acceso, por lo que la ruta queda disponible
 * sin sesión iniciada.
 */

type Section = {
  icon: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

const SECTIONS: Section[] = [
  {
    icon: '🏛️',
    title: '1. Responsable del tratamiento',
    paragraphs: [
      'EcoPillco es una aplicación independiente para consultar el recorrido del camión de residuos, reportar puntos críticos y seguir el servicio de limpieza pública del distrito de Pillco Marca (Huánuco, Perú).',
      'El responsable del tratamiento de los datos personales es el equipo de EcoPillco, con domicilio en Pillco Marca, Huánuco, Perú, conforme a la Ley N.º 29733, Ley de Protección de Datos Personales, y su reglamento.',
      `Para consultas sobre tus datos personales escríbenos a ${PRIVACY_EMAIL}.`,
      `EcoPillco no está afiliada, no pertenece ni representa a la Municipalidad Distrital de Pillco Marca ni a ninguna entidad del Estado peruano. La información del servicio se basa en datos públicos del distrito y puede contrastarse en: ${OFFICIAL_SOURCES_URL}.`,
    ],
  },
  {
    icon: '📋',
    title: '2. Datos que recopilamos',
    bullets: [
      'Datos de cuenta: nombre completo, DNI, fecha de nacimiento, teléfono celular, correo electrónico, contraseña cifrada y rol (ciudadano, conductor o administrativo).',
      'Domicilio: departamento, provincia y distrito donde vives, además de la dirección o referencia que agregas como punto de recojo y las coordenadas que marcas en el mapa.',
      'Reportes: descripción del problema, coordenadas y, si adjuntas evidencia, la fotografía del lugar.',
      'Actividad operativa: rutas asignadas, pesajes, registros de campo y novedades que reporta el personal del servicio.',
      'Datos técnicos: tipo de dispositivo, sistema operativo y registros de errores necesarios para mantener el servicio funcionando.',
    ],
  },
  {
    icon: '🎯',
    title: '3. Para qué usamos tus datos',
    bullets: [
      'Asignar a tu domicilio la ruta, el camión y el horario de recolección que le corresponden.',
      'Mantener actualizado el registro de vecinos del servicio con tu DNI, fecha de nacimiento y domicilio.',
      'Atender y dar seguimiento a los reportes vecinales que envías.',
      'Coordinar el recorrido del personal de limpieza y registrar los pesajes de residuos.',
      'Enviar avisos operativos, recordatorios de recojo y respuestas a tus solicitudes de ayuda.',
      'Verificar tu identidad mediante un código enviado a tu correo cuando ingresas como conductor o administrador.',
      'Elaborar estadísticas internas con datos agregados, sin identificar a personas, para mejorar el servicio.',
    ],
  },
  {
    icon: '⚖️',
    title: '4. Base legal',
    paragraphs: [
      'Tratamos tus datos porque nos das tu consentimiento al crear la cuenta y usar la app, y porque son necesarios para operar el servicio de consulta, reporte y seguimiento de residuos.',
      'Puedes retirar tu consentimiento en cualquier momento eliminando tu domicilio, tus reportes o tu cuenta, sin que ello afecte los tratamientos ya realizados.',
    ],
  },
  {
    icon: '🏠',
    title: '5. Tu domicilio y tu ubicación',
    paragraphs: [
      'La dirección de tu casa se guarda en el almacenamiento local de tu dispositivo, asociada a tu usuario. Solo se usa para mostrarte qué camión pasa por tu zona y a qué hora.',
      'La ubicación GPS se solicita únicamente cuando tocas "Usar mi ubicación actual" o marcas un punto en el mapa. No hacemos seguimiento de tu ubicación en segundo plano.',
      'Puedes actualizar o eliminar tu domicilio desde la sección "Mi domicilio y reportes". Para borrar tus reportes, fotos de evidencia o solicitudes de ayuda sin eliminar tu cuenta, escríbenos a ' + PRIVACY_EMAIL + '; también puedes eliminar toda tu cuenta desde "Mi cuenta" o en ecopillco.com/eliminar-cuenta.',
    ],
  },
  {
    icon: '🤝',
    title: '6. Con quién compartimos la información',
    bullets: [
      'Con el personal autorizado del servicio de limpieza pública (administrativos y conductores) que atiende rutas, reportes y avisos.',
      'Con el área de limpieza pública de la Municipalidad Distrital de Pillco Marca, a la que se canalizan los reportes y avisos del servicio.',
      'Con Supabase, proveedor que aloja la base de datos, la autenticación y las fotografías de evidencia. Trata la información solo por encargo nuestro y bajo obligaciones de confidencialidad.',
      'Con Google Maps y OpenStreetMap, que entregan las imágenes del mapa y convierten coordenadas en direcciones. Para eso reciben el área del mapa o el punto que consultas.',
      'Con el proveedor de correo que envía los códigos de verificación a tu dirección.',
      'Con autoridades competentes, únicamente cuando exista una obligación legal o un requerimiento válido.',
      'Nunca vendemos ni alquilamos tus datos personales a terceros con fines publicitarios.',
    ],
  },
  {
    icon: '🗓️',
    title: '7. Cuánto tiempo conservamos los datos',
    paragraphs: [
      'Los datos de tu cuenta se conservan mientras la cuenta esté activa. Los reportes y registros operativos se mantienen durante el plazo que exige la normativa aplicable y luego se eliminan o se anonimizan.',
      'Si solicitas la eliminación de tu cuenta, borramos tus datos personales salvo aquellos que debamos conservar por obligación legal.',
      'Puedes eliminar tu cuenta desde la sección "Mi cuenta" de la app o solicitarlo en ecopillco.com/eliminar-cuenta y en el correo de contacto. Si eres conductor y tienes registros operativos, coordinamos la baja por correo para no perder el historial del servicio.',
    ],
  },
  {
    icon: '🔒',
    title: '8. Cómo protegemos tu información',
    bullets: [
      'Las comunicaciones viajan cifradas mediante HTTPS.',
      'El acceso a la información está limitado por rol y por reglas de seguridad en la base de datos.',
      'Las cuentas de conductor y administrador usan verificación en dos pasos con un código enviado al correo.',
      'Las contraseñas se almacenan cifradas y nunca se muestran en la app.',
    ],
  },
  {
    icon: '🙋',
    title: '9. Tus derechos',
    paragraphs: [
      'Puedes ejercer tus derechos de acceso, rectificación, cancelación y oposición (derechos ARCO) desde el Centro de ayuda de la app o escribiendo a ' + PRIVACY_EMAIL + '.',
      'Responderemos en el plazo que establece la ley. Si consideras que no atendimos tu solicitud, puedes acudir a la Autoridad Nacional de Protección de Datos Personales.',
    ],
  },
  {
    icon: '🧒',
    title: '10. Menores de edad',
    paragraphs: [
      'La app está pensada para personas mayores de edad. Si un adolescente entre 14 y 18 años desea usarla, debe contar con la autorización de su padre, madre o tutor.',
    ],
  },
  {
    icon: '🍪',
    title: '11. Cookies y almacenamiento local',
    paragraphs: [
      'La versión web usa almacenamiento local y cookies técnicas para mantener tu sesión iniciada. No usamos cookies publicitarias ni de seguimiento entre sitios.',
      'En el celular, la app guarda tu sesión, tu domicilio y los registros pendientes de sincronizar en el almacenamiento del dispositivo.',
    ],
  },
  {
    icon: '📝',
    title: '12. Cambios a esta política',
    paragraphs: [
      'Si actualizamos esta política, publicaremos la nueva versión en la app y en ecopillco.com, indicando la fecha de la última actualización. El uso continuo de la app después de un cambio implica que aceptas la versión vigente.',
    ],
  },
];

export default function PrivacyScreen() {
  return <AppScreen title="Política de privacidad" subtitle="EcoPillco · Pillco Marca">
    <Card style={styles.hero}>
      <View style={styles.heroHead}>
        <View style={styles.heroIcon}><Text style={styles.heroEmoji}>🛡️</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text type="subtitle">Tu privacidad nos importa</Text>
          <Text type="small" themeColor="textSecondary">
            Te explicamos qué datos usa EcoPillco, para qué los usa y cómo puedes controlarlos.
          </Text>
        </View>
      </View>
      <Badge tone="green" dot>Última actualización: 30 de noviembre de 2026</Badge>
    </Card>

    {SECTIONS.map((section) => <Card key={section.title} style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionIcon}><Text style={styles.sectionEmoji}>{section.icon}</Text></View>
        <Text type="subtitle" style={styles.sectionTitle}>{section.title}</Text>
      </View>
      {section.paragraphs?.map((paragraph) => <Text key={paragraph} type="small" themeColor="textSecondary" style={styles.paragraph}>
        {paragraph}
      </Text>)}
      {section.bullets?.map((bullet) => <View key={bullet} style={styles.bulletRow}>
        <View style={styles.bulletDot} />
        <Text type="small" themeColor="textSecondary" style={styles.bulletText}>{bullet}</Text>
      </View>)}
    </Card>)}

    <Card style={styles.contact}>
      <Text type="subtitle">13. Contacto</Text>
      <Text type="small" themeColor="textSecondary">
        ¿Dudas sobre tus datos personales o quieres ejercer tus derechos? Escríbenos y te respondemos.
      </Text>
      <Pressable accessibilityRole="link" accessibilityLabel={`Escribir a ${PRIVACY_EMAIL}`}
        onPress={() => Linking.openURL(deletionMailto()).catch(() => undefined)}
        style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}>
        <Text style={styles.contactIcon}>✉️</Text>
        <Text type="smallBold" style={{ flex: 1 }}>{PRIVACY_EMAIL}</Text>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel="Abrir el sitio web de EcoPillco"
        onPress={() => Linking.openURL('https://ecopillco.com').catch(() => undefined)}
        style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}>
        <Text style={styles.contactIcon}>🌐</Text>
        <Text type="smallBold" style={{ flex: 1 }}>https://ecopillco.com</Text>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel="Cómo eliminar mi cuenta"
        onPress={() => router.push(DELETE_ACCOUNT_PATH)}
        style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}>
        <Text style={styles.contactIcon}>🗑️</Text>
        <Text type="smallBold" style={{ flex: 1 }}>Eliminar mi cuenta</Text>
      </Pressable>
      <Pressable accessibilityRole="link" accessibilityLabel="Ver las fuentes oficiales del distrito"
        onPress={() => router.push('/official-sources')}
        style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}>
        <Text style={styles.contactIcon}>🏛️</Text>
        <Text type="smallBold" style={{ flex: 1 }}>Fuentes oficiales del distrito</Text>
      </Pressable>
      <View style={styles.contactRow}>
        <Text style={styles.contactIcon}>📍</Text>
        <Text type="small" themeColor="textSecondary" style={{ flex: 1 }}>
          Pillco Marca, Huánuco, Perú.
        </Text>
      </View>
    </Card>

    <Notice success>
      Al usar EcoPillco aceptas esta política. Puedes dejar de usar la app y solicitar la eliminación de tu cuenta cuando lo desees.
    </Notice>
  </AppScreen>;
}

const styles = StyleSheet.create({
  hero: { gap: 12 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 26, lineHeight: 32 },

  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  sectionEmoji: { fontSize: 17, lineHeight: 23 },
  sectionTitle: { flex: 1, minWidth: 0, fontSize: 16.5, lineHeight: 23 },
  paragraph: { lineHeight: 21 },

  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: UI.primary, marginTop: 7 },
  bulletText: { flex: 1, minWidth: 0, lineHeight: 21 },

  contact: { gap: 9 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  contactIcon: { fontSize: 16, lineHeight: 22 },

  pressed: { opacity: 0.7 },
});

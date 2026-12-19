import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';
import { PRIVACY_EMAIL } from '@/constants/contact';
import { cardShadow, UI } from '@/constants/theme';
import { acceptDataPolicy } from '@/lib/data-policy';
import { useSession } from '@/lib/session';

/**
 * Aceptación obligatoria de la política de tratamiento de datos personales.
 *
 * Se muestra una sola vez a cada cuenta ciudadana, justo después de su primer
 * inicio de sesión y antes de la guía de bienvenida. Hasta pulsar el botón de
 * aceptación no se puede entrar al inicio.
 */

const POINTS: { icon: string; title: string; detail: string }[] = [
  {
    icon: '🏛️',
    title: 'Responsable',
    detail: 'EcoPillco, con domicilio en Pillco Marca (Huánuco, Perú), trata tus datos conforme a la Ley N.º 29733, Ley de Protección de Datos Personales, y su reglamento.',
  },
  {
    icon: '📋',
    title: 'Datos que recopilamos',
    detail: 'Nombre completo, DNI, fecha de nacimiento, teléfono, correo electrónico, domicilio (departamento, provincia y distrito), ubicación que marcas en el mapa y los reportes o fotos que envías.',
  },
  {
    icon: '🎯',
    title: 'Para qué los usamos',
    detail: 'Para asignar a tu domicilio la ruta y horario de recolección, atender tus reportes vecinales, enviarte avisos del servicio y elaborar estadísticas internas sin identificar a personas.',
  },
  {
    icon: '🤝',
    title: 'Con quién los compartimos',
    detail: 'Solo con el personal autorizado del servicio de limpieza pública y con proveedores que operan la app bajo obligaciones de confidencialidad (por ejemplo, el alojamiento de datos y los mapas). Nunca vendemos tus datos.',
  },
  {
    icon: '🙋',
    title: 'Tus derechos',
    detail: `Puedes ejercer tus derechos de acceso, rectificación, cancelación y oposición (ARCO), retirar tu consentimiento o eliminar tu cuenta desde "Mi cuenta" o escribiendo a ${PRIVACY_EMAIL}.`,
  },
];

export default function DataPolicyScreen() {
  const insets = useSafeAreaInsets();
  const { profile } = useSession();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Sin sesión no hay consentimiento que registrar.
  useEffect(() => {
    if (!profile?.id) router.replace('/login');
  }, [profile?.id]);

  const accept = async () => {
    if (saving || !profile?.id) return;
    setSaving(true);
    setError('');
    try {
      await acceptDataPolicy(profile.id);
      router.replace('/');
    } catch {
      setError('No pudimos guardar tu aceptación. Inténtalo de nuevo.');
      setSaving(false);
    }
  };

  return <View style={styles.screen}>
    <StatusBar style="light" />

    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.brand}>EcoPillco.</Text>
      <Text style={styles.brandSub}>Portal ciudadano · Primer ingreso</Text>
    </View>

    <ScrollView style={styles.body} showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, { paddingBottom: 18 + insets.bottom }]}>
      <View style={styles.heroCard}>
        <View style={styles.heroIcon}><Text style={styles.heroEmoji}>🛡️</Text></View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={styles.kicker}>ANTES DE CONTINUAR</Text>
          <Text style={styles.title}>Política de tratamiento de datos personales</Text>
        </View>
      </View>

      <Text style={styles.intro}>
        Para usar EcoPillco necesitamos tu consentimiento para tratar tus datos personales.
        Lee el resumen y, si estás de acuerdo, pulsa el botón de aceptación.
      </Text>

      <View style={styles.pointsCard}>
        {POINTS.map((point) => <View key={point.title} style={styles.point}>
          <View style={styles.pointIcon}><Text style={styles.pointEmoji}>{point.icon}</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={styles.pointTitle}>{point.title}</Text>
            <Text style={styles.pointDetail}>{point.detail}</Text>
          </View>
        </View>)}
      </View>

      <Pressable accessibilityRole="link" accessibilityLabel="Leer la política completa"
        onPress={() => router.push('/privacy')}
        style={({ pressed }) => [styles.fullLink, pressed && styles.pressed]}>
        <Text style={styles.fullLinkText}>📖 Leer la política completa</Text>
      </Pressable>

      {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}

      <AppButton title="Acepto la política de tratamiento de datos" icon="✅"
        loading={saving} disabled={saving || !profile?.id} onPress={() => void accept()} />

      <Text style={styles.note}>
        Solo te pediremos esta aceptación una vez. Después podrás usar la app normalmente
        y consultar la política cuando quieras desde el menú.
      </Text>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background },

  header: { backgroundColor: UI.primary, paddingHorizontal: 18, paddingBottom: 18, gap: 2, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, ...cardShadow },
  brand: { color: '#FFFFFF', fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4 },
  brandSub: { color: 'rgba(255,255,255,0.82)', fontSize: 11.5, lineHeight: 16, fontWeight: '600' },

  body: { flex: 1 },
  content: { paddingHorizontal: 14, paddingTop: 14, gap: 14 },

  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface, borderRadius: 22, borderWidth: 1, borderColor: UI.border, padding: 16, ...cardShadow },
  heroIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  heroEmoji: { fontSize: 26, lineHeight: 32 },
  kicker: { color: UI.primary, fontSize: 9.5, lineHeight: 13, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: UI.ink, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3 },
  intro: { color: UI.muted, fontSize: 12.5, lineHeight: 18, fontWeight: '600', paddingHorizontal: 2 },

  pointsCard: { backgroundColor: UI.surface, borderRadius: 22, borderWidth: 1, borderColor: UI.border, padding: 14, gap: 13, ...cardShadow },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pointIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  pointEmoji: { fontSize: 15, lineHeight: 20 },
  pointTitle: { color: UI.ink, fontSize: 13, lineHeight: 18, fontWeight: '800' },
  pointDetail: { color: UI.muted, fontSize: 12, lineHeight: 17, fontWeight: '600' },

  fullLink: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 2 },
  fullLinkText: { color: UI.primaryDark, fontSize: 12.5, lineHeight: 17, fontWeight: '700', textDecorationLine: 'underline' },

  errorBox: { backgroundColor: UI.dangerTint, borderRadius: 14, padding: 11 },
  errorText: { color: UI.danger, fontSize: 12, lineHeight: 17, fontWeight: '600' },

  note: { color: '#8A9CB3', textAlign: 'center', fontSize: 11, lineHeight: 16, fontWeight: '600', paddingHorizontal: 6 },

  pressed: { opacity: 0.7 },
});

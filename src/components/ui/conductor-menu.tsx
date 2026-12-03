import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { useSession, type Role } from '@/lib/session';

type ConductorMenuOption = { label: string; icon: string; detail: string; href: Href };

/**
 * Menú desplegable del conductor: tipificación de residuos primero, control
 * mensual, ruta asignada, mapa, avisos y ayuda, registro operativo y política
 * de privacidad.
 */
export const CONDUCTOR_MENU_OPTIONS: ConductorMenuOption[] = [
  { label: 'Tipificación de residuos', icon: '♻️', detail: 'Clasificación y pesajes de cada parada', href: '/waste-typing' },
  { label: 'Control del mes', icon: '📊', detail: 'kg, registros, incidencias y usuarios atendidos', href: '/driver-month' },
  { label: 'Mi perfil', icon: '👤', detail: 'Tus datos, ruta y actividad', href: '/account' },
  { label: 'Ruta asignada', icon: '🚛', detail: 'Tu recorrido, camión y avance', href: '/collector-route' },
  { label: 'Mapa', icon: '🗺️', detail: 'Camión y sector en tiempo real', href: '/collector-map' },
  { label: 'Mapa en vivo', icon: '🧭', detail: 'Pantalla completa del recorrido', href: '/collector-live-map' },
  { label: 'Avisos', icon: '🔔', detail: 'Mensajes del equipo de limpieza', href: '/notifications' },
  { label: 'Reportes de incidentes', icon: '⚠️', detail: 'Obstáculos, rechazos y problemas de la ruta', href: '/help-tutorials' },
  { label: 'Registro operativo', icon: '📝', detail: 'Novedades del recorrido en campo', href: '/field-registro' },
  { label: 'Política de privacidad', icon: '🛡️', detail: 'Cómo tratamos tus datos', href: '/privacy' },
];

const ROLE_LABEL: Record<Role, string> = {
  ciudadano: 'Ciudadano',
  conductor: 'Conductor',
  cuadrilla: 'Cuadrilla',
  supervisor: 'Supervisor',
  administrativo: 'Administrativo',
};

/**
 * Botón ☰ del header con el menú desplegable anclado arriba a la derecha.
 * Incluye la tarjeta del perfil del conductor y la opción de cerrar sesión.
 */
export function ConductorMenu({ active }: { active?: string }) {
  const { profile, signOut } = useSession();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => { if (!busy) setOpen(false); };
  const go = (option: ConductorMenuOption) => {
    setOpen(false);
    if (option.href === '/privacy' || option.href === '/account') router.push(option.href);
    else router.replace(option.href);
  };
  const handleSignOut = async () => {
    setBusy(true);
    setError('');
    try {
      await signOut();
      setOpen(false);
    } catch {
      setError('No se pudo cerrar la sesión. Inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };

  const name = profile?.name?.trim() || 'Conductor';
  const initial = name.charAt(0).toUpperCase();

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir menú del conductor" hitSlop={8}
      onPress={() => { setError(''); setOpen(true); }}
      style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
      <Text style={styles.triggerIcon}>☰</Text>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú"
          style={StyleSheet.absoluteFill} onPress={close} />

        <View style={[styles.panel, { marginTop: insets.top + 58, maxHeight: Math.max(320, height - insets.top - 90) }]}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
              <Text style={styles.profileRole} numberOfLines={1}>
                {profile?.displayRole ?? ROLE_LABEL[profile?.role ?? 'conductor']} · EcoPillco
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú" hitSlop={8}
              onPress={close} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.options} showsVerticalScrollIndicator={false}>
            {CONDUCTOR_MENU_OPTIONS.map((option) => {
              const selected = active === option.label;
              return <Pressable key={option.label} accessibilityRole="button" accessibilityLabel={option.label}
                accessibilityState={{ selected }} onPress={() => go(option)}
                style={({ pressed }) => [styles.option, selected && styles.optionActive, pressed && styles.pressed]}>
                <View style={styles.optionIcon}><Text style={styles.optionIconText}>{option.icon}</Text></View>
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
                  <Text style={styles.optionDetail} numberOfLines={1}>{option.detail}</Text>
                </View>
                <Text style={styles.optionChevron}>›</Text>
              </Pressable>;
            })}
          </ScrollView>

          <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Cerrando sesión' : 'Cerrar sesión'}
            disabled={busy} onPress={handleSignOut}
            style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
            {busy
              ? <ActivityIndicator color={UI.danger} />
              : <><Text style={styles.signOutIcon}>🚪</Text><Text style={styles.signOutLabel}>Cerrar sesión</Text></>}
          </Pressable>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.footnote}>EcoPillco · Pillco Marca</Text>
        </View>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  trigger: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  triggerIcon: { fontSize: 20, lineHeight: 26, color: UI.primaryDark, fontWeight: '800' },

  overlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', alignItems: 'flex-end', paddingHorizontal: 12 },
  panel: {
    width: '100%', maxWidth: 380, backgroundColor: UI.surface, borderRadius: 22,
    borderWidth: 1, borderColor: UI.border, padding: 14, gap: 12, ...cardShadow,
  },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingBottom: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 18, lineHeight: 24, fontWeight: '800' },
  profileName: { color: UI.ink, fontSize: 15, lineHeight: 20, fontWeight: '800' },
  profileRole: { color: UI.muted, fontSize: 11.5, lineHeight: 16, fontWeight: '600' },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 12, lineHeight: 16, fontWeight: '800', color: UI.muted },

  scroll: { flexGrow: 0, flexShrink: 1 },
  options: { gap: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.input, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: UI.border },
  optionActive: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  optionIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  optionIconText: { fontSize: 17, lineHeight: 23 },
  optionLabel: { color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  optionLabelSelected: { color: UI.primaryDark, fontWeight: '800' },
  optionDetail: { color: UI.muted, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  optionChevron: { fontSize: 18, lineHeight: 24, color: UI.muted, fontWeight: '800' },

  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(220,38,38,0.35)', backgroundColor: 'rgba(220,38,38,0.08)', paddingVertical: 11, minHeight: 44 },
  signOutIcon: { fontSize: 16, lineHeight: 22 },
  signOutLabel: { color: UI.danger, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  error: { color: UI.danger, fontSize: 11.5, lineHeight: 16, textAlign: 'center', fontWeight: '600' },
  footnote: { color: UI.muted, fontSize: 10, lineHeight: 14, textAlign: 'center', fontWeight: '600' },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

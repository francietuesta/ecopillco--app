import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { useSession, type Role } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';

export type CitizenMenuOption = { label: string; icon: string; href: Href };

/**
 * Menú desplegable del ciudadano: Inicio, Novedades, Avisos, Beneficios,
 * Alerta Ciudadana (reportes), Mi domicilio, Mapa en vivo,
 * Cronograma distrital, Calificar el servicio y Política de privacidad.
 */
export const CITIZEN_MENU_OPTIONS: CitizenMenuOption[] = [
  { label: 'Inicio', icon: '🏠', href: '/' },
  { label: 'Novedades', icon: '📰', href: '/news' },
  { label: 'Avisos sobre el servicio de recolección', icon: '🔔', href: '/notifications' },
  { label: 'Mi saldo ecológico', icon: '♻️', href: '/balance' as Href },
  { label: 'Beneficios', icon: '🎁', href: '/promotions' },
  { label: 'Alerta Ciudadana', icon: '🚨', href: '/alert-residuos' },
  { label: 'Mi domicilio', icon: '🏠', href: '/citizen-map' },
  { label: 'Mapa en vivo', icon: '🗺️', href: '/citizen-live-map' },
  { label: 'Cronograma distrital', icon: '🗓️', href: '/schedule' },
  { label: 'Calificar el servicio', icon: '⭐', href: '/rating' },
  { label: 'Cómo funciona la app', icon: '🎓', href: { pathname: '/citizen-tour', params: { replay: '1' } } },
  { label: 'Tutoriales', icon: '📚', href: '/tutorials' },
  { label: 'Mi perfil', icon: '👤', href: '/account' },
  { label: 'Política de privacidad', icon: '🛡️', href: '/privacy' },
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
 * Incluye la tarjeta del perfil del usuario y la opción de cerrar sesión.
 */
export function CitizenMenu({ active, variant = 'default' }: { active?: string; variant?: 'default' | 'overlay' }) {
  const { profile, signOut } = useSession();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => { if (!busy) setOpen(false); };
  const go = (href: Href) => {
    setOpen(false);
    if (!profile && href === '/account') { goToLogin('register'); return; }
    router.replace(href);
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

  const name = profile?.name?.trim() || 'Invitado';
  const initial = name.charAt(0).toUpperCase();

  return <>
    <Pressable accessibilityRole="button"
      accessibilityLabel="Abrir menú" hitSlop={8}
      onPress={() => { setError(''); setOpen(true); }}
      style={({ pressed }) => [styles.trigger, variant === 'overlay' && styles.triggerOverlay, pressed && styles.pressed]}>
      <Text style={[styles.triggerIcon, variant === 'overlay' && styles.triggerIconOverlay]}>☰</Text>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú"
          style={StyleSheet.absoluteFill} onPress={close} />

        <View style={[styles.panel, { marginTop: insets.top + 58, maxHeight: Math.max(320, height - insets.top - 90) }]}>
          <View style={styles.profileRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={profile ? 'Ver mi perfil' : 'Iniciar sesión o crear cuenta'}
              onPress={() => {
                setOpen(false);
                if (!profile) { goToLogin('register'); return; }
                router.push('/account');
              }}
              style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{initial}</Text></View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
                <Text style={styles.profileRole} numberOfLines={1}>
                  {profile
                    ? `${profile.displayRole ?? ROLE_LABEL[profile.role] ?? 'Ciudadano'} · Ver mi perfil ›`
                    : 'Inicia sesión o crea tu cuenta ›'}
                </Text>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú" hitSlop={8}
              onPress={close} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.options} showsVerticalScrollIndicator={false}>
            {CITIZEN_MENU_OPTIONS.map((option) => {
              const selected = active === option.label;
              return <Pressable key={option.label} accessibilityRole="button" accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                onPress={() => go(option.href)}
                style={({ pressed }) => [styles.option, selected && styles.optionActive, pressed && styles.pressed]}>
                <View style={styles.optionIcon}><Text style={styles.optionIconText}>{option.icon}</Text></View>
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
                <Text style={styles.optionChevron}>›</Text>
              </Pressable>;
            })}
          </ScrollView>

          {profile ? (
            <Pressable accessibilityRole="button" accessibilityLabel={busy ? 'Cerrando sesión' : 'Cerrar sesión'}
              disabled={busy} onPress={handleSignOut}
              style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
              {busy
                ? <ActivityIndicator color={UI.danger} />
                : <><Text style={styles.signOutIcon}>🚪</Text><Text style={styles.signOutLabel}>Cerrar sesión</Text></>}
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Iniciar sesión o crear cuenta"
              onPress={() => { setOpen(false); goToLogin('register'); }}
              style={({ pressed }) => [styles.signIn, pressed && styles.pressed]}>
              <Text style={styles.signInIcon}>👤</Text>
              <Text style={styles.signInLabel}>Iniciar sesión o crear cuenta</Text>
            </Pressable>
          )}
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
  triggerOverlay: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.primary, ...cardShadow },
  triggerIconOverlay: { color: '#FFFFFF' },

  overlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.35)', alignItems: 'flex-end', paddingHorizontal: 12 },
  panel: {
    width: '100%', maxWidth: 360, backgroundColor: UI.surface, borderRadius: 22,
    borderWidth: 1, borderColor: UI.border, padding: 14, gap: 12, ...cardShadow,
  },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingBottom: 4 },
  profileButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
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
  optionIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  optionIconText: { fontSize: 16, lineHeight: 22 },
  optionLabel: { flex: 1, color: UI.ink, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  optionLabelSelected: { color: UI.primaryDark, fontWeight: '800' },
  optionChevron: { fontSize: 18, lineHeight: 24, color: UI.muted, fontWeight: '800' },

  signIn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: UI.primary, backgroundColor: UI.tint, paddingVertical: 11, minHeight: 44 },
  signInIcon: { fontSize: 16, lineHeight: 22 },
  signInLabel: { color: UI.primaryDark, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(220,38,38,0.35)', backgroundColor: 'rgba(220,38,38,0.08)', paddingVertical: 11, minHeight: 44 },
  signOutIcon: { fontSize: 16, lineHeight: 22 },
  signOutLabel: { color: UI.danger, fontSize: 14, lineHeight: 19, fontWeight: '800' },
  error: { color: UI.danger, fontSize: 11.5, lineHeight: 16, textAlign: 'center', fontWeight: '600' },
  footnote: { color: UI.muted, fontSize: 10, lineHeight: 14, textAlign: 'center', fontWeight: '600' },

  pressed: { opacity: 0.85 },
});

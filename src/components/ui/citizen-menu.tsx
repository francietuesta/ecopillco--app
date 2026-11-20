import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, UI } from '@/constants/theme';

export type CitizenMenuOption = { label: string; icon: string; href: Href };

/**
 * Menú desplegable del ciudadano: Inicio, Novedades, Avisos, Beneficios,
 * Centro de ayuda, Reportar un problema y Cronograma distrital.
 */
export const CITIZEN_MENU_OPTIONS: CitizenMenuOption[] = [
  { label: 'Inicio', icon: '🏠', href: '/' },
  { label: 'Novedades', icon: '📰', href: '/news' },
  { label: 'Avisos', icon: '🔔', href: '/notifications' },
  { label: 'Beneficios', icon: '🎁', href: '/promotions' },
  { label: 'Centro de ayuda', icon: '💡', href: '/help-tutorials' },
  { label: 'Reportar un problema', icon: '📍', href: '/citizen-map' },
  { label: 'Cronograma distrital', icon: '🗓️', href: '/schedule' },
];

export function CitizenMenu({ active }: { active?: string }) {
  const [open, setOpen] = useState(false);
  const go = (href: Href) => {
    setOpen(false);
    router.replace(href);
  };

  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel="Abrir menú" hitSlop={8}
      onPress={() => setOpen(true)}
      style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
      <View style={styles.triggerIcon}><Text style={styles.triggerEmoji}>☰</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold" style={styles.triggerTitle}>Menú</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>Explora el portal ciudadano</Text>
      </View>
      <Text style={styles.triggerChevron}>⌄</Text>
    </Pressable>

    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text type="subtitle" style={styles.sheetTitle}>Menú</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú" hitSlop={8}
                onPress={() => setOpen(false)} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
            <View style={styles.options}>
              {CITIZEN_MENU_OPTIONS.map((option) => {
                const selected = active === option.label;
                return <Pressable key={option.label} accessibilityRole="button" accessibilityLabel={option.label}
                  accessibilityState={{ selected }} aria-pressed={selected}
                  onPress={() => go(option.href)} style={({ pressed }) => [styles.option, selected && styles.optionActive, pressed && styles.pressed]}>
                  <View style={styles.optionIcon}><Text style={styles.optionIconText}>{option.icon}</Text></View>
                  <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
                  <Text style={styles.optionChevron}>›</Text>
                </Pressable>;
              })}
            </View>
            <Text style={styles.footnote}>Municipalidad Distrital de Pillcomarca · EcoPillco</Text>
          </View>
        </ScrollView>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface, borderRadius: 18, borderWidth: 1, borderColor: UI.border, padding: 14, ...cardShadow },
  triggerIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  triggerEmoji: { fontSize: 19, lineHeight: 25 },
  triggerTitle: { color: UI.ink, fontSize: 14.5, lineHeight: 20, fontWeight: '800' },
  triggerChevron: { fontSize: 22, lineHeight: 28, color: UI.muted, fontWeight: '800' },

  overlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.58)' },
  scroll: { flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', padding: 16, paddingBottom: 32, width: '100%' },
  sheet: { width: '100%', backgroundColor: UI.surface, borderRadius: 22, borderWidth: 1, borderColor: UI.border, padding: 18, gap: 14, ...cardShadow },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { flex: 1, color: UI.ink, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: UI.muted },
  options: { gap: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.input, borderRadius: 16, padding: 13, borderWidth: 1, borderColor: UI.border },
  optionActive: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  optionIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  optionIconText: { fontSize: 20, lineHeight: 26 },
  optionLabel: { flex: 1, color: UI.ink, fontSize: 14.5, lineHeight: 20, fontWeight: '600' },
  optionLabelSelected: { color: UI.primaryDark, fontWeight: '800' },
  optionChevron: { fontSize: 20, lineHeight: 26, color: UI.muted, fontWeight: '800' },
  footnote: { color: UI.muted, fontSize: 10.5, lineHeight: 15, textAlign: 'center', fontWeight: '600' },

  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});

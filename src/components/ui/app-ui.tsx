import { type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, TextInput, type TextInputProps, View, type ViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, UI } from '@/constants/theme';

export function AppScreen({ title, subtitle, children, action, back = true, scroll = true, footer }: PropsWithChildren<{
  title: string; subtitle?: string; action?: ReactNode; back?: boolean; scroll?: boolean; footer?: ReactNode;
}>) {
  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.header}>
        {back && <Pressable accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}
          style={s.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Text style={s.arrow}>‹</Text>
        </Pressable>}
        <View style={s.grow}><Text type="subtitle">{title}</Text>{subtitle && <Text type="small" themeColor="textSecondary">{subtitle}</Text>}</View>
        {action}
      </View>
      <KeyboardAvoidingView style={s.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={s.content}>{children}</ScrollView> : <View style={s.grow}>{children}</View>}
      </KeyboardAvoidingView>
      {footer}
    </SafeAreaView>
  );
}

export function Card({ style, ...props }: ViewProps) { return <View style={[s.card, style]} {...props} />; }
export function SectionTitle({ children }: PropsWithChildren) { return <Text type="subtitle" style={s.section}>{children}</Text>; }
export function Badge({ children, tone = 'green' }: PropsWithChildren<{ tone?: 'green' | 'blue' | 'amber' | 'gray' }>) {
  const colors = { green: [UI.tint, UI.primary], blue: ['#EFF6FF', UI.blue], amber: ['#FFFBEB', UI.amber], gray: ['#F3F4F6', UI.muted] }[tone];
  return <View style={[s.badge, { backgroundColor: colors[0] }]}><Text type="smallBold" style={{ color: colors[1], fontSize: 12 }}>{children}</Text></View>;
}
export function AppButton({ title, onPress, loading, disabled, secondary = false }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }}
    aria-disabled={disabled || loading} aria-busy={loading} disabled={disabled || loading} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (loading || disabled) && s.disabled, pressed && s.pressed]}>
    {loading ? <ActivityIndicator color={secondary ? UI.primary : '#FFFFFF'} /> :
      <Text style={[s.buttonText, secondary && { color: UI.primary }]}>{title}</Text>}
  </Pressable>;
}
export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return <View style={s.field}><Text type="smallBold">{label}</Text><TextInput accessibilityLabel={label} aria-label={label}
    placeholderTextColor="#9CA3AF" {...props} style={[s.input, props.multiline && s.multiline, style]} /></View>;
}
export function Notice({ children, error = false }: PropsWithChildren<{ error?: boolean }>) {
  return <View accessibilityLiveRegion="polite" style={[s.notice, error && { backgroundColor: UI.dangerTint }]}>
    <Text type="small" style={{ color: error ? UI.danger : UI.primary }}>{children}</Text></View>;
}
export function EmptyState({ title, description }: { title: string; description: string }) {
  return <Card style={s.empty}><Text style={s.emptyIcon}>◎</Text><Text type="subtitle">{title}</Text><Text themeColor="textSecondary" type="small" style={s.center}>{description}</Text></Card>;
}
export function Chips({ values, value, onChange }: { values: string[]; value: string; onChange: (v: string) => void }) {
  return <View style={s.chips}>{values.map((v) => <Pressable key={v} accessibilityRole="button"
    accessibilityState={{ selected: v === value }} aria-pressed={v === value} onPress={() => onChange(v)} style={[s.chip, v === value && s.chipActive]}>
    <Text type="smallBold" style={{ color: v === value ? '#FFFFFF' : UI.muted }}>{v}</Text></Pressable>)}</View>;
}
const tabs: { label: string; icon: string; href: Href }[] = [
  { label: 'Inicio', icon: '⌂', href: '/' }, { label: 'Novedades', icon: '▤', href: '/news' },
  { label: 'Beneficios', icon: '◇', href: '/promotions' }, { label: 'Servicios', icon: '⊞', href: '/explore' },
];
export function CitizenNav({ active }: { active: string }) {
  return <View style={s.nav}>{tabs.map((t) => <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label}
    accessibilityState={{ selected: active === t.label }} onPress={() => router.replace(t.href)} style={s.navItem}>
    <Text style={[s.navIcon, { color: active === t.label ? UI.primary : UI.muted }]}>{t.icon}</Text>
    <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', color: active === t.label ? UI.primary : UI.muted }}>{t.label}</Text>
  </Pressable>)}</View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background }, grow: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, backgroundColor: UI.background },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  arrow: { fontSize: 32, lineHeight: 36, color: UI.ink },
  content: { padding: 20, paddingTop: 4, paddingBottom: 32, gap: 20 },
  card: { backgroundColor: UI.surface, borderRadius: 20, padding: 20, gap: 12, ...cardShadow },
  section: { marginTop: 4 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  button: { minHeight: 54, borderRadius: 16, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center', padding: 14 },
  secondary: { backgroundColor: UI.tint }, buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  field: { gap: 8 }, input: { minHeight: 52, borderWidth: 1, borderColor: UI.border, borderRadius: 14, padding: 14, color: UI.ink, backgroundColor: '#F9FAFB', fontSize: 15 },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  notice: { padding: 14, backgroundColor: UI.tint, borderRadius: 14 },
  empty: { alignItems: 'center', paddingVertical: 32 }, emptyIcon: { fontSize: 36, lineHeight: 44, color: UI.primary }, center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  chipActive: { backgroundColor: UI.primary, borderColor: UI.primary },
  nav: { backgroundColor: UI.surface, flexDirection: 'row', borderTopWidth: 1, borderTopColor: UI.border, paddingVertical: 8 },
  navItem: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  navIcon: { fontSize: 25, lineHeight: 30 },
});

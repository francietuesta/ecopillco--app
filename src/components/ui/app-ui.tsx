import { type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, TextInput, type TextInputProps, View, type ViewProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { useSession } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';

/**
 * Brand header backdrop: a solid brand blue plus soft light blobs, including
 * a warm orange glow that echoes the blue-to-orange reference gradient.
 */
function HeaderBackdrop() {
  return <>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: UI.primary }]} />
    <View pointerEvents="none" style={s.blobTop} />
    <View pointerEvents="none" style={s.blobSide} />
    <View pointerEvents="none" style={s.blobBottom} />
  </>;
}

export function AppScreen({ title, subtitle, children, action, back = true, onBack, scroll = true, footer, headerExtra, contentStyle }: PropsWithChildren<{
  title: string; subtitle?: string; action?: ReactNode; back?: boolean; onBack?: () => void; scroll?: boolean;
  footer?: ReactNode; headerExtra?: ReactNode; contentStyle?: ViewStyle;
}>) {
  const insets = useSafeAreaInsets();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return <View style={s.screen}>
    <View style={[s.header, { paddingTop: insets.top + 6 }]}>
      <HeaderBackdrop />
      <View style={s.headerRow}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}
            style={({ pressed }) => [s.headerButton, pressed && s.headerButtonPressed]}
            onPress={goBack}>
            <Text style={s.headerArrow}>←</Text>
          </Pressable>
        ) : (
          <View accessibilityElementsHidden style={s.headerButton}>
            <Image source={require('@/assets/images/logo-mark.png')} style={s.headerLogo} resizeMode="contain" />
          </View>
        )}
        <View style={s.headerCenter}>
          <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={s.headerSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {action ?? <View style={s.headerSpacer} />}
      </View>
      {headerExtra ? <View style={s.headerExtra}>{headerExtra}</View> : null}
    </View>
    <KeyboardAvoidingView style={s.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.content, contentStyle]}>{children}</ScrollView>
        : <View style={[s.grow, contentStyle]}>{children}</View>}
    </KeyboardAvoidingView>
    {footer ? <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 8) }]}>{footer}</View> : null}
  </View>;
}

export function Card({ style, ...props }: ViewProps) { return <View style={[s.card, style]} {...props} />; }

export function HeroCard({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[s.heroCard, style]}>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: UI.primary }]} />
    <View pointerEvents="none" style={s.heroBlobA} />
    <View pointerEvents="none" style={s.heroBlobB} />
    {children}
  </View>;
}

export function SectionTitle({ children, action }: PropsWithChildren<{ action?: ReactNode }>) {
  return <View style={s.sectionRow}>
    <Text type="subtitle" style={s.section}>{children}</Text>
    {action}
  </View>;
}

export function Badge({ children, tone = 'green', dot = false }: PropsWithChildren<{ tone?: 'green' | 'blue' | 'amber' | 'gray' | 'red'; dot?: boolean }>) {
  const colors = {
    green: [UI.tint, UI.primaryDark], blue: [UI.tintStrong, UI.blue],
    amber: [UI.accentTint, UI.amber], gray: ['#F1F5FA', UI.muted], red: [UI.dangerTint, UI.danger],
  }[tone];
  return <View style={[s.badge, { backgroundColor: colors[0] }]}>
    {dot ? <View style={[s.badgeDot, { backgroundColor: colors[1] }]} /> : null}
    <Text type="smallBold" style={{ color: colors[1], fontSize: 11, lineHeight: 16 }}>{children}</Text>
  </View>;
}

export function AppButton({ title, onPress, loading, disabled, secondary = false, variant, icon, compact = false, color }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean; secondary?: boolean;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger'; icon?: string; compact?: boolean;
  /** Optional brand accent for modules with their own approved palette. */
  color?: string;
}) {
  const kind = variant ?? (secondary ? 'secondary' : 'primary');
  const light = kind === 'secondary' || kind === 'outline';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || loading, busy: loading }}
    aria-disabled={disabled || loading} aria-busy={loading} disabled={disabled || loading} onPress={onPress}
    style={({ pressed }) => [
      s.button,
      kind === 'primary' && color ? { backgroundColor: color } : null,
      kind === 'secondary' && s.buttonSecondary,
      kind === 'outline' && s.buttonOutline,
      kind === 'danger' && s.buttonDanger,
      compact && s.buttonCompact,
      (loading || disabled) && s.disabled,
      pressed && s.pressed,
    ]}>
    {loading ? <ActivityIndicator color={light ? UI.primary : '#FFFFFF'} /> :
      <Text style={[s.buttonText, light && { color: UI.primaryDark }, compact && s.buttonTextCompact]}>
        {icon ? `${icon}  ` : ''}{title}
      </Text>}
  </Pressable>;
}

export function Field({ label, icon, right, hint, style, ...props }: TextInputProps & {
  label?: string; icon?: string; right?: ReactNode; hint?: string;
}) {
  return <View style={s.field}>
    {label ? <Text type="smallBold" style={s.fieldLabel}>{label}</Text> : null}
    <View style={[s.inputRow, props.multiline && s.inputRowMultiline]}>
      {icon ? <Text style={s.inputIcon}>{icon}</Text> : null}
      <TextInput accessibilityLabel={label} aria-label={label} placeholderTextColor="#8CA0B8"
        {...props} style={[s.input, props.multiline && s.multiline, style]} />
      {right}
    </View>
    {hint ? <Text type="small" style={s.fieldHint}>{hint}</Text> : null}
  </View>;
}

export function Notice({ children, error = false, success = false }: PropsWithChildren<{ error?: boolean; success?: boolean }>) {
  const tone = error ? UI.danger : success ? UI.primaryDark : '#47566E';
  return <View accessibilityLiveRegion="polite" style={[s.notice, error && { backgroundColor: UI.dangerTint }]}>
    <View style={[s.noticeIconWrap, error && { backgroundColor: '#FADBD7' }]}>
      <Text style={[s.noticeIcon, { color: tone }]}>{error ? '!' : success ? '✓' : 'i'}</Text>
    </View>
    <Text type="small" style={{ color: tone, flex: 1 }}>{children}</Text>
  </View>;
}

export function EmptyState({ title, description, icon = '🌱' }: { title: string; description: string; icon?: string }) {
  return <Card style={s.empty}>
    <View style={s.emptyIconWrap}><Text style={s.emptyIcon}>{icon}</Text></View>
    <Text type="subtitle" style={s.center}>{title}</Text>
    <Text themeColor="textSecondary" type="small" style={s.center}>{description}</Text>
  </Card>;
}

export function Chips({ values, value, onChange }: { values: string[]; value: string; onChange: (v: string) => void }) {
  return <View style={s.chips}>{values.map((v) => <Pressable key={v} accessibilityRole="button"
    accessibilityState={{ selected: v === value }} aria-pressed={v === value} onPress={() => onChange(v)}
    style={({ pressed }) => [s.chip, v === value && s.chipActive, pressed && s.pressed]}>
    <Text type="smallBold" style={{ color: v === value ? '#FFFFFF' : UI.muted, fontSize: 13 }}>{v}</Text>
  </Pressable>)}</View>;
}

export function SearchBar({ value, onChangeText, placeholder = 'Buscar…' }: {
  value: string; onChangeText: (v: string) => void; placeholder?: string;
}) {
  return <View style={s.search}>
    <Text style={s.searchIcon}>🔍</Text>
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#8CA0B8"
      accessibilityLabel={placeholder} style={s.searchInput} returnKeyType="search" />
  </View>;
}

export function ActionTile({ icon, title, detail, onPress, badge }: {
  icon: string; title: string; detail?: string; onPress: () => void; badge?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={({ pressed }) => [s.tile, pressed && s.tilePressed]}>
    {badge ? <View style={s.tileBadge}><Text style={s.tileBadgeText}>{badge}</Text></View> : null}
    <View style={s.tileIcon}><Text style={s.tileIconText}>{icon}</Text></View>
    <Text type="smallBold" style={s.tileTitle}>{title}</Text>
    {detail ? <Text style={s.tileDetail}>{detail}</Text> : null}
  </Pressable>;
}

export function Stat({ value, label, icon }: { value: string | number; label: string; icon?: string }) {
  return <View style={s.stat}>
    {icon ? <Text style={s.statIcon}>{icon}</Text> : null}
    <Text style={s.statValue}>{value}</Text>
    <Text type="small" style={s.statLabel}>{label}</Text>
  </View>;
}

export function ProgressBar({ value, color = UI.primary }: { value: number; color?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}
    style={s.progressTrack}>
    <View style={[s.progressFill, { width: `${clamped}%`, backgroundColor: color }]} />
  </View>;
}

const tabs: { label: string; icon: string; href: Href }[] = [
  { label: 'Inicio', icon: '⌂', href: '/' }, { label: 'Novedades', icon: '▤', href: '/news' },
  { label: 'Avisos', icon: '◉', href: '/notifications' },
  { label: 'Beneficios', icon: '◇', href: '/promotions' }, { label: 'Servicios', icon: '⊞', href: '/explore' },
];

export function CitizenNav({ active }: { active: string }) {
  const { profile } = useSession();
  return <View style={s.nav}>{tabs.map((t) => {
    const selected = active === t.label;
    return <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label}
      accessibilityState={{ selected }}
      onPress={() => {
        if (!profile) { goToLogin('register'); return; }
        router.replace(t.href);
      }}
      style={({ pressed }) => [s.navItem, pressed && s.pressed]}>
      <View style={[s.navIconWrap, selected && s.navIconWrapActive]}>
        <Text style={[s.navIcon, { color: selected ? UI.primary : '#8CA0B8' }]}>{t.icon}</Text>
      </View>
      <Text style={{ fontSize: 10.5, lineHeight: 15, fontWeight: '700', color: selected ? UI.primaryDark : '#8CA0B8' }}>{t.label}</Text>
    </Pressable>;
  })}</View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background }, grow: { flex: 1, minWidth: 0 },

  // Header
  header: { backgroundColor: UI.primary, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 22, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerCenter: { flex: 1, minWidth: 0, alignItems: 'center', gap: 1 },
  headerTitle: { color: '#FFFFFF', fontSize: 19, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' },
  headerSubtitle: { color: 'rgba(255,255,255,0.84)', fontSize: 12, lineHeight: 17, fontWeight: '600', textAlign: 'center' },
  headerButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  headerButtonPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  headerArrow: { fontSize: 22, lineHeight: 26, fontWeight: '800', color: UI.primaryDark },
  headerLogo: { width: 34, height: 34 },
  headerSpacer: { width: 44, height: 44 },
  headerExtra: { marginTop: 16 },
  blobTop: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: UI.primaryBright, opacity: 0.5, top: -130, right: -60 },
  blobSide: { position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: UI.accent, opacity: 0.45, top: -40, right: 40 },
  blobBottom: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: UI.primaryDeep, opacity: 0.18, bottom: -120, left: -50 },

  content: { padding: 20, paddingTop: 20, paddingBottom: 36, gap: 18 },
  footer: { backgroundColor: UI.background, paddingTop: 2 },

  card: { backgroundColor: UI.surface, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  heroCard: { borderRadius: 22, padding: 20, gap: 10, overflow: 'hidden' },
  heroBlobA: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: UI.primaryBright, opacity: 0.55, top: -90, right: -40 },
  heroBlobB: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#F9BE72', opacity: 0.32, bottom: -60, right: 40 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 2 },
  section: { flex: 1, minWidth: 0 },

  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start' },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },

  button: { minHeight: 54, borderRadius: 16, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 14, ...softShadow },
  buttonSecondary: { backgroundColor: UI.tint, shadowOpacity: 0, elevation: 0 },
  buttonOutline: { backgroundColor: UI.surface, borderWidth: 1.5, borderColor: UI.primary, shadowOpacity: 0, elevation: 0 },
  buttonDanger: { backgroundColor: UI.danger },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16, textAlign: 'center' },
  buttonCompact: { minHeight: 42, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 8, shadowOpacity: 0, elevation: 0 },
  buttonTextCompact: { fontSize: 13.5 },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },

  field: { gap: 7 },
  fieldLabel: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, borderWidth: 1, borderColor: UI.border, borderRadius: 16, paddingHorizontal: 14, backgroundColor: UI.input },
  inputRowMultiline: { alignItems: 'flex-start', paddingVertical: 12 },
  inputIcon: { fontSize: 16, lineHeight: 22 },
  input: { flex: 1, minHeight: 50, paddingVertical: 12, color: UI.ink, fontSize: 15, fontWeight: '500' },
  multiline: { minHeight: 100, textAlignVertical: 'top', paddingTop: 2 },
  fieldHint: { color: UI.muted, fontSize: 12, lineHeight: 17 },

  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, backgroundColor: UI.tint, borderRadius: 16 },
  noticeIconWrap: { width: 24, height: 24, borderRadius: 12, backgroundColor: UI.tintStrong, alignItems: 'center', justifyContent: 'center' },
  noticeIcon: { fontSize: 12, lineHeight: 16, fontWeight: '800' },

  empty: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  emptyIconWrap: { width: 56, height: 56, borderRadius: 18, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyIcon: { fontSize: 26, lineHeight: 32 },
  center: { textAlign: 'center' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 15, paddingVertical: 9, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, justifyContent: 'center' },
  chipActive: { backgroundColor: UI.primary, borderColor: UI.primary },

  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 18, borderRadius: 999, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  searchIcon: { fontSize: 16, lineHeight: 22 },
  searchInput: { flex: 1, minHeight: 52, fontSize: 15, color: UI.ink, fontWeight: '500' },

  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 132, backgroundColor: UI.surface, borderRadius: 20, borderWidth: 1, borderColor: UI.border, paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', gap: 6, ...cardShadow },
  tilePressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  tileBadge: { position: 'absolute', top: 10, right: 10, backgroundColor: UI.tint, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tileBadgeText: { fontSize: 9.5, lineHeight: 14, fontWeight: '800', color: UI.primaryDark, letterSpacing: 0.3 },
  tileIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  tileIconText: { fontSize: 27, lineHeight: 34 },
  tileTitle: { textAlign: 'center', fontSize: 13.5, lineHeight: 19 },
  tileDetail: { textAlign: 'center', color: UI.muted, fontSize: 11, lineHeight: 16 },

  stat: { flex: 1, minWidth: 0, backgroundColor: UI.input, borderRadius: 16, borderWidth: 1, borderColor: UI.border, padding: 13, gap: 1 },
  statIcon: { fontSize: 17, lineHeight: 22 },
  statValue: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: UI.ink, letterSpacing: -0.6 },
  statLabel: { color: UI.muted, fontSize: 11.5, lineHeight: 16 },

  progressTrack: { height: 9, borderRadius: 999, backgroundColor: '#E4EBF5', overflow: 'hidden' },
  progressFill: { height: 9, borderRadius: 999 },

  nav: { flexDirection: 'row', backgroundColor: UI.surface, marginHorizontal: 12, marginBottom: 8, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 24, borderWidth: 1, borderColor: UI.border, ...cardShadow },
  navItem: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2 },
  navIconWrap: { width: 40, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  navIconWrapActive: { backgroundColor: UI.tint },
  navIcon: { fontSize: 21, lineHeight: 26 },
});

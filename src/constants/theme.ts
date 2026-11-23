/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es), etc.
 */

import '@/lib/global-styles';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0F2137',
    background: '#F4F7FC',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E8F1FE',
    textSecondary: '#64748B',
  },
  dark: {
    text: '#0F2137',
    background: '#F4F7FC',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E8F1FE',
    textSecondary: '#64748B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 480;

/**
 * Blue-first palette with a warm orange accent, taken from the municipal
 * brand reference: deep blue headers, soft blue surfaces, orange highlights
 * and white cards with a light outline.
 */
export const UI = {
  background: '#F4F7FC', surface: '#FFFFFF', ink: '#0F2137', muted: '#64748B',
  primary: '#0F62D6', primaryDark: '#0B4CA8', primaryDeep: '#072F6B', primaryBright: '#4F9CFF',
  accent: '#F28A1E', accentTint: '#FEF0DE', tint: '#E8F1FE', tintStrong: '#CFE2FD',
  border: '#DFE8F4', danger: '#C0392B', dangerTint: '#FDECEA', blue: '#0F62D6', amber: '#C2660B',
  input: '#F7FAFF', veil: 'rgba(255,255,255,0.18)',
} as const;

export const cardShadow = {
  shadowColor: '#0B2545', shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.07, shadowRadius: 18, elevation: 3,
};

export const softShadow = {
  shadowColor: '#0B2545', shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.06, shadowRadius: 10, elevation: 2,
};

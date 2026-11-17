/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#111827',
    background: '#F4F6F8',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECFDF5',
    textSecondary: '#6B7280',
  },
  dark: {
    text: '#111827',
    background: '#F4F6F8',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECFDF5',
    textSecondary: '#6B7280',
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

export const UI = {
  background: '#F4F6F8', surface: '#FFFFFF', ink: '#111827', muted: '#6B7280',
  primary: '#10B981', accent: '#10B981', tint: '#ECFDF5', border: '#E5E7EB',
  danger: '#B91C1C', dangerTint: '#FEF2F2', blue: '#0284C7', amber: '#B45309',
} as const;

export const cardShadow = {
  shadowColor: '#111827', shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08, shadowRadius: 16, elevation: 3,
};

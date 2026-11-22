/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es), etc.
 */

import '@/lib/global-styles';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#12281B',
    background: '#F4F8F5',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E7F6ED',
    textSecondary: '#657C6D',
  },
  dark: {
    text: '#12281B',
    background: '#F4F8F5',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E7F6ED',
    textSecondary: '#657C6D',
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
 * Green-first palette inspired by the service's brand: deep green headers,
 * soft mint surfaces and white cards with a light outline.
 */
export const UI = {
  background: '#F4F8F5', surface: '#FFFFFF', ink: '#12281B', muted: '#657C6D',
  primary: '#0C9B4F', primaryDark: '#077A3D', primaryDeep: '#055E2F', primaryBright: '#38C97D',
  accent: '#0C9B4F', tint: '#E9F7EE', tintStrong: '#CFEFDC', border: '#E1EBE4',
  danger: '#C0392B', dangerTint: '#FDECEA', blue: '#1273A6', amber: '#B45309',
  input: '#F7FBF8', veil: 'rgba(255,255,255,0.18)',
} as const;

export const cardShadow = {
  shadowColor: '#0C3A23', shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.07, shadowRadius: 18, elevation: 3,
};

export const softShadow = {
  shadowColor: '#0C3A23', shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.06, shadowRadius: 10, elevation: 2,
};

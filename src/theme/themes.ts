export type ThemeKey = 'lavender' | 'mist' | 'rose';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  primary: string;
  primaryDark: string;
  secondary: string;
  primarySoft: string;
  primaryBorder: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  inputBg: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  shadow: string;
  white: string;
  chartGrid: string;
  track: string;
  gold: string;
}

export interface Theme {
  key: ThemeKey;
  name: string;
  description: string;
  colors: ThemeColors;
}

const shared = {
  primary: '#16A34A',
  primaryDark: '#15803D',
  secondary: '#22C55E',
  primarySoft: '#DCFCE7',
  primaryBorder: '#BBF7D0',
  text: '#14291F',
  textSecondary: '#4B6B5A',
  textMuted: '#8AA396',
  success: '#059669',
  successSoft: '#DCFCE7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  info: '#2563EB',
  infoSoft: '#DBEAFE',
  overlay: 'rgba(10, 30, 20, 0.48)',
  shadow: '#052E16',
  white: '#FFFFFF',
  chartGrid: '#E8F3EC',
  track: '#EEF2F0',
  gold: '#F59E0B',
};

export const THEMES: Record<ThemeKey, Theme> = {
  lavender: {
    key: 'lavender',
    name: 'Green',
    description: 'Classic My Spents look. Soft green.',
    colors: {
      ...shared,
      background: '#F4FBF6',
      surface: '#FFFFFF',
      surfaceMuted: '#EAF5EE',
      border: '#E2EFE6',
      inputBg: '#F7FCF8',
    },
  },
  mist: {
    key: 'mist',
    name: 'Mist',
    description: 'A cool, airy tint with the same green accent.',
    colors: {
      ...shared,
      background: '#F2F8F5',
      surface: '#FFFFFF',
      surfaceMuted: '#EAF2EE',
      border: '#E2ECE6',
      inputBg: '#F7FBF9',
    },
  },
  rose: {
    key: 'rose',
    name: 'Rose',
    description: 'A gentle warm tint with the same green accent.',
    colors: {
      ...shared,
      background: '#F6FBF8',
      surface: '#FFFFFF',
      surfaceMuted: '#EDF5F0',
      border: '#E5EFE9',
      inputBg: '#F9FCFA',
    },
  },
};

export const DEFAULT_THEME_KEY: ThemeKey = 'lavender';

export const THEME_OPTIONS: { key: ThemeKey; name: string; description: string }[] = [
  { key: 'lavender', name: THEMES.lavender.name, description: THEMES.lavender.description },
  { key: 'mist', name: THEMES.mist.name, description: THEMES.mist.description },
  { key: 'rose', name: THEMES.rose.name, description: THEMES.rose.description },
];

export function resolveTheme(key: string | null | undefined): Theme {
  if (key && key in THEMES) {
    return THEMES[key as ThemeKey];
  }
  return THEMES[DEFAULT_THEME_KEY];
}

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
  primary: '#6D28D9',
  primaryDark: '#5B21B6',
  secondary: '#7C3AED',
  primarySoft: '#EDE9FE',
  primaryBorder: '#DDD6FE',
  text: '#1E1B2E',
  textSecondary: '#6B6880',
  textMuted: '#9A97AB',
  success: '#059669',
  successSoft: '#DCFCE7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  info: '#2563EB',
  infoSoft: '#DBEAFE',
  overlay: 'rgba(24, 16, 48, 0.48)',
  shadow: '#2E1065',
  white: '#FFFFFF',
  chartGrid: '#EFEAF8',
  track: '#EEF0F6',
  gold: '#F59E0B',
};

export const THEMES: Record<ThemeKey, Theme> = {
  lavender: {
    key: 'lavender',
    name: 'Lavender',
    description: 'Classic My Spents look. Soft lavender and purple.',
    colors: {
      ...shared,
      background: '#F8F7FC',
      surface: '#FFFFFF',
      surfaceMuted: '#F3F1FA',
      border: '#ECEAF4',
      inputBg: '#FAF9FD',
    },
  },
  mist: {
    key: 'mist',
    name: 'Mist',
    description: 'A cool, airy tint with the same purple accent.',
    colors: {
      ...shared,
      background: '#F4F8FC',
      surface: '#FFFFFF',
      surfaceMuted: '#EEF3FA',
      border: '#E7EEF5',
      inputBg: '#F8FAFD',
    },
  },
  rose: {
    key: 'rose',
    name: 'Rose',
    description: 'A gentle warm tint with the same purple accent.',
    colors: {
      ...shared,
      background: '#FCF7FA',
      surface: '#FFFFFF',
      surfaceMuted: '#F9EFF5',
      border: '#F1E7EE',
      inputBg: '#FDF9FB',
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

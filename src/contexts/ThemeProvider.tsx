import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { resolveTheme, type Theme, type ThemeColors, type ThemeKey } from '@/theme/themes';
import { useAuth } from './AuthContext';

interface ThemeContextValue {
  theme: Theme;
  colors: ThemeColors;
  themeKey: ThemeKey;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function ThemeValueProvider({ themeKey, children }: { themeKey: ThemeKey | undefined; children: ReactNode }) {
  const value = useMemo<ThemeContextValue>(() => {
    const theme = resolveTheme(themeKey);
    return { theme, colors: theme.colors, themeKey: theme.key };
  }, [themeKey]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Theme follows the signed-in user's saved preference. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  return <ThemeValueProvider themeKey={profile?.theme_preference}>{children}</ThemeValueProvider>;
}

/** Default lavender theme for screens shown before authentication is available. */
export function SetupThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeValueProvider themeKey="lavender">{children}</ThemeValueProvider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}

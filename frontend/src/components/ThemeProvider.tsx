import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'dark' | 'light' | 'system';

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const initialState: ThemeProviderState = {
  theme: 'system',
  setTheme: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({ children, defaultTheme, storageKey, ...props }: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(storageKey) as Theme) || defaultTheme);

  useEffect(() => {
    const root = window.document.documentElement;
    const apply = (dark: boolean) => {
      root.classList.toggle('dark', dark);
      root.classList.toggle('light', !dark);
      const color = dark ? '#0a0a0a' : '#ffffff';
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', color));
    };

    if (theme === 'system') {
      const system = window.matchMedia('(prefers-color-scheme: dark)');
      const sync = () => apply(system.matches);
      sync();
      system.addEventListener('change', sync);
      return () => system.removeEventListener('change', sync);
    }

    apply(theme === 'dark');
  }, [theme]);

  const updateTheme = useCallback((theme: Theme) => {
    localStorage.setItem(storageKey, theme);
    setTheme(theme);
  }, [storageKey]);
  const value = useMemo(() => ({ theme, setTheme: updateTheme }), [theme, updateTheme]);

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined) throw new Error('useTheme must be used within a ThemeProvider');

  return context;
};

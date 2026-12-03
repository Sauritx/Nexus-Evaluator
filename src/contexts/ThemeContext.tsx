import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ThemePreference } from '../shared/types';

interface ThemeContextValue {
  themePreference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setThemePreference: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'dark') return 'dark';
  if (pref === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function applyThemeToDom(pref: ThemePreference): 'light' | 'dark' {
  const resolved = resolveTheme(pref);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.colorScheme = resolved;
  }
  return resolved;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themePreference, setThemePrefState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('nexus-theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {
      // ignore storage failure
    }
    return 'light';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    applyThemeToDom(themePreference)
  );

  useEffect(() => {
    setResolvedTheme(applyThemeToDom(themePreference));

    if (themePreference === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => {
        setResolvedTheme(applyThemeToDom('system'));
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', handler);
        return () => media.removeEventListener('change', handler);
      }
      media.addListener(handler);
      return () => media.removeListener(handler);
    }
  }, [themePreference]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePrefState(pref);
    setResolvedTheme(applyThemeToDom(pref));
    try {
      localStorage.setItem('nexus-theme', pref);
    } catch {
      // ignore
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ themePreference, resolvedTheme, setThemePreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { DEFAULT_THEME_PREFERENCE, THEME_PREFERENCES, THEME_STORAGE_KEY } from './constants';
import {
  applyResolvedTheme,
  detectSystemTheme,
  getInitialThemePreference,
  resolveTheme,
} from './detectTheme';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(getInitialThemePreference);
  const [systemTheme, setSystemTheme] = useState(detectSystemTheme);

  const resolvedTheme = useMemo(
    () => resolveTheme(preference),
    [preference, systemTheme],
  );

  const setPreference = useCallback((nextPreference) => {
    const value = THEME_PREFERENCES.includes(nextPreference)
      ? nextPreference
      : DEFAULT_THEME_PREFERENCE;

    setPreferenceState(value);

    try {
      localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    applyResolvedTheme(resolvedTheme);

    if (typeof document === 'undefined') {
      return undefined;
    }

    const root = document.documentElement;
    root.classList.add('theme-transition');

    const timeoutId = window.setTimeout(() => {
      root.classList.remove('theme-transition');
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return undefined;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');

    function handleChange(event) {
      setSystemTheme(event.matches ? 'dark' : 'light');
    }

    handleChange(media);

    media.addEventListener('change', handleChange);

    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  const value = useMemo(() => ({
    preference,
    resolvedTheme,
    setPreference,
  }), [preference, resolvedTheme, setPreference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }

  return context;
}

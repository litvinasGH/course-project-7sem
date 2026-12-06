import {
  DEFAULT_THEME_PREFERENCE,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
} from './constants';

export function detectSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'dark';
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(preference) {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }

  return detectSystemTheme();
}

export function getInitialThemePreference() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);

    if (THEME_PREFERENCES.includes(stored)) {
      return stored;
    }
  } catch {
    // ignore storage errors
  }

  return DEFAULT_THEME_PREFERENCE;
}

export function applyResolvedTheme(theme) {
  if (typeof document === 'undefined') {
    return;
  }

  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

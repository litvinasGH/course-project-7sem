import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LOCALES } from './constants';

export function detectBrowserLocale() {
  const languages = navigator.languages?.length
    ? navigator.languages
    : [navigator.language || navigator.userLanguage || DEFAULT_LOCALE];

  const match = languages.find((lang) => String(lang).toLowerCase().startsWith('ru'));

  return match ? 'ru' : DEFAULT_LOCALE;
}

export function getInitialLocale() {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);

    if (LOCALES.includes(stored)) {
      return stored;
    }
  } catch {
    // ignore storage errors
  }

  return detectBrowserLocale();
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY } from './constants';
import { getInitialLocale } from './detectLocale';
import { messages } from './locales';
import { createTranslator } from './translate';

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(getInitialLocale);

  const setLocale = useCallback((nextLocale) => {
    const value = messages[nextLocale] ? nextLocale : DEFAULT_LOCALE;
    setLocaleState(value);

    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, value);
    } catch {
      // ignore storage errors
    }
  }, []);

  const t = useMemo(
    () => createTranslator(messages[locale] || messages[DEFAULT_LOCALE]),
    [locale],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t('nav.brand');
  }, [locale, t]);

  const value = useMemo(() => ({
    locale,
    setLocale,
    t,
  }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }

  return context;
}

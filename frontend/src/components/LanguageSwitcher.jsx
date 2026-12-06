import { LOCALES } from '../i18n/constants';
import { useTranslation } from '../hooks/useTranslation';

export default function LanguageSwitcher({ className = '', showLabel = true }) {
  const { locale, setLocale, t } = useTranslation();

  return (
    <label className={`language-switcher ${className}`.trim()}>
      {showLabel ? <span className="language-switcher-label">{t('language.label')}</span> : null}
      <select
        className="language-switcher-select"
        value={locale}
        onChange={(event) => setLocale(event.target.value)}
        aria-label={t('language.label')}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {t(`language.${code}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

import { THEME_PREFERENCES } from '../theme/constants';
import { useTheme } from '../hooks/useTheme';
import { useTranslation } from '../hooks/useTranslation';

export default function ThemeSwitcher({ className = '', showLabel = true }) {
  const { preference, setPreference } = useTheme();
  const { t } = useTranslation();

  return (
    <label className={`theme-switcher ${className}`.trim()}>
      {showLabel ? <span className="theme-switcher-label">{t('theme.label')}</span> : null}
      <select
        className="theme-switcher-select"
        value={preference}
        onChange={(event) => setPreference(event.target.value)}
        aria-label={t('theme.label')}
      >
        {THEME_PREFERENCES.map((value) => (
          <option key={value} value={value}>
            {t(`theme.${value}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

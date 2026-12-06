import { ROLE_OPTIONS } from '../utils/roles';
import { roleLabel } from '../utils/labels';
import { useTranslation } from '../hooks/useTranslation';

export default function RoleSelectCards({
  value,
  onChange,
  error = '',
  disabled = false,
}) {
  const { t } = useTranslation();

  return (
    <div className="role-select">
      <div className="role-select-header">
        <span>{t('profile.setup.role')}</span>
        <p className="muted role-select-hint">{t('profile.setup.roleHint')}</p>
      </div>
      <div className="role-select-grid" role="radiogroup" aria-label={t('profile.setup.role')}>
        {ROLE_OPTIONS.map((option) => {
          const selected = value === option.value;
          const descriptionKey = `profile.setup.roleDescriptions.${option.roleKey}`;

          return (
            <button
              key={option.value}
              type="button"
              className={`role-card ${selected ? 'role-card--selected' : ''}`}
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
            >
              <span className="role-card-title">{roleLabel(option.roleKey, t)}</span>
              <span className="role-card-description muted">{t(descriptionKey)}</span>
            </button>
          );
        })}
      </div>
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}

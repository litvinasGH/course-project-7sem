import { useTranslation } from '../hooks/useTranslation';

export default function GoogleOAuthButton({ disabled = false }) {
  const { t } = useTranslation();

  function handleClick() {
    window.location.assign('/api/auth/oauth/google');
  }

  return (
    <button
      className="button oauth-google"
      type="button"
      onClick={handleClick}
      disabled={disabled}
    >
      {t('auth.google.continue')}
    </button>
  );
}

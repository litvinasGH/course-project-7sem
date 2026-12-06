import { useTranslation } from '../hooks/useTranslation';

export default function GitHubOAuthButton({ disabled = false }) {
  const { t } = useTranslation();

  function handleClick() {
    window.location.assign('/api/auth/oauth/github');
  }

  return (
    <button
      className="button oauth-github"
      type="button"
      onClick={handleClick}
      disabled={disabled}
    >
      {t('auth.github.continue')}
    </button>
  );
}

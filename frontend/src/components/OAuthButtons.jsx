import GitHubOAuthButton from './GitHubOAuthButton.jsx';
import GoogleOAuthButton from './GoogleOAuthButton.jsx';
import { useTranslation } from '../hooks/useTranslation';

export default function OAuthButtons({ disabled = false }) {
  const { t } = useTranslation();

  return (
    <>
      <div className="auth-divider" role="presentation">
        <span>{t('auth.oauth.divider')}</span>
      </div>
      <div className="oauth-buttons">
        <GitHubOAuthButton disabled={disabled} />
        <GoogleOAuthButton disabled={disabled} />
      </div>
    </>
  );
}

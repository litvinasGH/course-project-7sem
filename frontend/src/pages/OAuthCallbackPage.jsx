import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { translateApiErrorPayload } from '../i18n/apiErrors';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { needsOnboarding } from '../utils/onboarding';
import { LoadingState } from '../components/StateBlock.jsx';
import { logger } from '../utils/logger';

export default function OAuthCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { establishSession } = useAuth();
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const provider = searchParams.get('provider') || 'github';

  useEffect(() => {
    let active = true;

    async function completeOAuth() {
      const oauthError = searchParams.get('error');

      if (oauthError) {
        if (active) {
          setError(translateApiErrorPayload({ error: oauthError }, t));
        }
        return;
      }

      const token = searchParams.get('token');

      if (!token) {
        if (active) {
          setError(t('auth.oauth.callbackMissingToken'));
        }
        return;
      }

      try {
        const user = await establishSession(token);

        if (!active) {
          return;
        }

        navigate(
          needsOnboarding(user) ? '/profile/setup' : homePathForUser(user),
          { replace: true },
        );
      } catch (err) {
        logger.error('oauth_callback_failed', { provider, error: err });
        if (active) {
          setError(t('auth.oauth.callbackFailed'));
        }
      }
    }

    completeOAuth();

    return () => {
      active = false;
    };
  }, [establishSession, navigate, provider, searchParams, t]);

  if (error) {
    return (
      <section className="auth-page">
        <div className="panel auth-card dashboard-card form-grid">
          <h1>{t('auth.oauth.callbackTitle')}</h1>
          <Alert type="error">{error}</Alert>
          <Link className="button secondary" to="/login">{t('auth.oauth.backToLogin')}</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="auth-page">
      <LoadingState>{t('auth.oauth.completing')}</LoadingState>
    </section>
  );
}

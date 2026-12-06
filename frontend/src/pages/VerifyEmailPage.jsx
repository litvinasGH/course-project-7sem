import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { LoadingState } from '../components/StateBlock.jsx';
import { needsOnboarding } from '../utils/onboarding';
import { homePathForUser } from '../utils/roles';

export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { establishSession } = useAuth();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setError(t('auth.verify.missingToken'));
      setLoading(false);
      return;
    }

    async function verify() {
      try {
        const { data } = await authApi.verifyEmail(token);
        await establishSession(data.token);
        const user = data.user;

        if (needsOnboarding(user)) {
          navigate('/profile/setup', { replace: true });
        } else {
          navigate(homePathForUser(user), { replace: true });
        }
      } catch (err) {
        setError(getApiError(err, t));
        setLoading(false);
      }
    }

    verify();
  }, [searchParams, t, navigate, establishSession]);

  if (loading) {
    return <LoadingState>{t('auth.verify.verifying')}</LoadingState>;
  }

  return (
    <section className="auth-page">
      <div className="panel auth-card dashboard-card">
        <h1>{t('auth.verify.failedTitle')}</h1>
        <Alert type="error">{error}</Alert>
        <p className="muted">
          <Link to="/verify-email/pending">{t('auth.verify.resend')}</Link>
          {' · '}
          <Link to="/login">{t('auth.verify.backToLogin')}</Link>
        </p>
      </div>
    </section>
  );
}

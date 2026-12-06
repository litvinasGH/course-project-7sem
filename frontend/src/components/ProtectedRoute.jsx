import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { needsOnboarding } from '../utils/onboarding';
import { needsEmailVerification } from '../utils/emailVerification';
import { LoadingState } from './StateBlock.jsx';

export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return <LoadingState>{t('common.loadingSession')}</LoadingState>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (needsEmailVerification(user)) {
    return <Navigate to="/verify-email/pending" replace state={{ email: user.email }} />;
  }

  if (needsOnboarding(user)) {
    return <Navigate to="/profile/setup" replace />;
  }

  if (roles?.length && !roles.includes(user.role)) {
    return (
      <section className="panel dashboard-card">
        <h1>{t('access.deniedTitle')}</h1>
        <p className="muted">{t('access.deniedDescription')}</p>
        <Link className="button secondary" to={homePathForUser(user)}>
          {t('access.goToDashboard')}
        </Link>
      </section>
    );
  }

  return children;
}

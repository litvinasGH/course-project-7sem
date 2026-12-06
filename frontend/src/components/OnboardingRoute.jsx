import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { LoadingState } from './StateBlock.jsx';

export default function OnboardingRoute({ children }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return <LoadingState>{t('common.loadingSession')}</LoadingState>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.onboarding_completed) {
    return <Navigate to={homePathForUser(user)} replace />;
  }

  return children;
}

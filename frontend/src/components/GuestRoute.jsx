import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { needsOnboarding } from '../utils/onboarding';
import { LoadingState } from './StateBlock.jsx';

export default function GuestRoute({ children }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return <LoadingState>{t('common.loadingSession')}</LoadingState>;
  }

  if (user) {
    return (
      <Navigate
        to={needsOnboarding(user) ? '/profile/setup' : homePathForUser(user)}
        replace
      />
    );
  }

  return children;
}

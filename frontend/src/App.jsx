import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import GuestRoute from './components/GuestRoute.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import OnboardingRoute from './components/OnboardingRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import CreateProjectPage from './pages/CreateProjectPage.jsx';
import ProjectDetailsPage from './pages/ProjectDetailsPage.jsx';
import VacanciesPage from './pages/VacanciesPage.jsx';
import VacancyPage from './pages/VacancyPage.jsx';
import ApplicationsPage from './pages/ApplicationsPage.jsx';
import InterviewsPage from './pages/InterviewsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import PublicProfilePage from './pages/PublicProfilePage.jsx';
import ProfileSetupPage from './pages/ProfileSetupPage.jsx';
import OAuthCallbackPage from './pages/OAuthCallbackPage.jsx';
import VerifyEmailPage from './pages/VerifyEmailPage.jsx';
import VerifyEmailPendingPage from './pages/VerifyEmailPendingPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import { useAuth } from './hooks/useAuth.jsx';
import { homePathForUser } from './utils/roles';
import { needsOnboarding } from './utils/onboarding';

function HomeRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (needsOnboarding(user)) {
    return <Navigate to="/profile/setup" replace />;
  }

  return <Navigate to={homePathForUser(user)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomeRedirect />} />
        <Route
          path="/login"
          element={(
            <GuestRoute>
              <LoginPage />
            </GuestRoute>
          )}
        />
        <Route
          path="/register"
          element={(
            <GuestRoute>
              <RegisterPage />
            </GuestRoute>
          )}
        />
        <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
        <Route path="/oauth/github/callback" element={<OAuthCallbackPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route
          path="/verify-email/pending"
          element={(
            <GuestRoute>
              <VerifyEmailPendingPage />
            </GuestRoute>
          )}
        />
        <Route
          path="/forgot-password"
          element={(
            <GuestRoute>
              <ForgotPasswordPage />
            </GuestRoute>
          )}
        />
        <Route
          path="/reset-password"
          element={(
            <GuestRoute>
              <ResetPasswordPage />
            </GuestRoute>
          )}
        />
        <Route
          path="/profile"
          element={(
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/users/:id"
          element={(
            <ProtectedRoute>
              <PublicProfilePage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/profile/setup"
          element={(
            <OnboardingRoute>
              <ProfileSetupPage />
            </OnboardingRoute>
          )}
        />
        <Route
          path="/projects"
          element={(
            <ProtectedRoute roles={['candidate', 'project_manager']}>
              <ProjectsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/projects/new"
          element={(
            <ProtectedRoute roles={['project_manager']}>
              <CreateProjectPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/projects/:id"
          element={(
            <ProtectedRoute roles={['candidate', 'project_manager']}>
              <ProjectDetailsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/vacancies"
          element={(
            <ProtectedRoute roles={['candidate']}>
              <VacanciesPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/vacancies/:id"
          element={(
            <ProtectedRoute roles={['candidate', 'project_manager']}>
              <VacancyPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/applications"
          element={(
            <ProtectedRoute roles={['candidate']}>
              <ApplicationsPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/interviews"
          element={(
            <ProtectedRoute roles={['interviewer']}>
              <InterviewsPage />
            </ProtectedRoute>
          )}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

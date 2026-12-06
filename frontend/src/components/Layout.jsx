import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import LanguageSwitcher from './LanguageSwitcher.jsx';
import ThemeSwitcher from './ThemeSwitcher.jsx';
import {
  canBrowseProjects,
  isCandidate,
  isInterviewer,
  isManager,
} from '../utils/roles';
import Avatar from './Avatar.jsx';
import { roleLabel } from '../utils/labels';

export default function Layout() {
  const { user } = useAuth();
  const { t } = useTranslation();

  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink className="brand" to="/">{t('nav.brand')}</NavLink>
        <nav className="nav">
          <ThemeSwitcher />
          <LanguageSwitcher />
          {user ? (
            <>
              {canBrowseProjects(user) && <NavLink to="/projects">{t('nav.projects')}</NavLink>}
              {isCandidate(user) && <NavLink to="/vacancies">{t('nav.vacancies')}</NavLink>}
              {isManager(user) && <NavLink to="/projects/new">{t('nav.newProject')}</NavLink>}
              {isCandidate(user) && <NavLink to="/applications">{t('nav.myApplications')}</NavLink>}
              {isInterviewer(user) && <NavLink to="/interviews">{t('nav.interviews')}</NavLink>}
              <NavLink to="/profile" className="user-pill user-pill-link">
                <Avatar user={user} name={user.name} size="sm" />
                <span className="user-pill-text">
                  {user.name} · {roleLabel(user.role, t)}
                </span>
              </NavLink>
            </>
          ) : (
            <>
              <NavLink to="/login">{t('nav.login')}</NavLink>
              <NavLink to="/register">{t('nav.register')}</NavLink>
            </>
          )}
        </nav>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}

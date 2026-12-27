import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import LanguageSwitcher from './LanguageSwitcher.jsx';
import ThemeSwitcher from './ThemeSwitcher.jsx';
import NotificationsBell from './NotificationsBell.jsx';
import {
  canBrowseProjects,
  isAdmin,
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
              <NotificationsBell />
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
      {isAdmin(user) ? (
        <nav className="admin-bar" aria-label={t('admin.nav.label')}>
          <span className="admin-bar-label">{t('admin.nav.label')}</span>
          <div className="admin-bar-links">
            <NavLink to="/admin/overview">{t('admin.nav.overview')}</NavLink>
            <NavLink to="/admin/users">{t('admin.nav.users')}</NavLink>
            <NavLink to="/admin/projects">{t('admin.nav.projects')}</NavLink>
            <NavLink to="/admin/vacancies">{t('admin.nav.vacancies')}</NavLink>
            <NavLink to="/admin/tags">{t('admin.nav.tags')}</NavLink>
          </div>
        </nav>
      ) : null}
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}

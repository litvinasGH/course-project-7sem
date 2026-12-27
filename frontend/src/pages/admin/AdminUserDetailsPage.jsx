import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import Avatar from '../../components/Avatar.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
import GitHubLink from '../../components/GitHubLink.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useTranslation } from '../../hooks/useTranslation';
import { formatDateTime } from '../../utils/data';
import { roleLabel } from '../../utils/labels';
import {
  ADMIN_ROLES,
  userStatusLabel,
  userStatusTone,
} from '../../utils/admin';
import { logger } from '../../utils/logger';

const ACTIVITY_STATS = [
  { key: 'applications_count', labelKey: 'admin.users.activityApplications' },
  { key: 'interviews_count', labelKey: 'admin.users.activityInterviews' },
  { key: 'owned_projects_count', labelKey: 'admin.users.activityOwnedProjects' },
  { key: 'project_memberships_count', labelKey: 'admin.users.activityProjectMemberships' },
  { key: 'notifications_count', labelKey: 'admin.users.activityNotifications' },
  { key: 'admin_actions_count', labelKey: 'admin.users.activityAdminActions' },
];

export default function AdminUserDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser, refreshUser } = useAuth();
  const { t, locale } = useTranslation();
  const [user, setUser] = useState(null);
  const [activity, setActivity] = useState(null);
  const [roleDraft, setRoleDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [statusDialog, setStatusDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    let active = true;

    async function loadUser() {
      setLoading(true);
      setError('');

      try {
        const { data } = await adminApi.user(id);

        if (active) {
          setUser(data.user);
          setActivity(data.activity || null);
          setRoleDraft(data.user?.role || '');
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('admin_user_details_load_failed', { user_id: id, message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadUser();

    return () => {
      active = false;
    };
  }, [id, t]);

  function openStatusDialog(nextActive) {
    if (!user) {
      return;
    }

    setError('');
    setMessage('');
    setReason('');
    setStatusDialog({ nextActive });
  }

  async function confirmStatusChange() {
    if (!statusDialog || !user || busy) {
      return;
    }

    setBusy('status');
    setError('');
    setMessage('');

    try {
      const { data } = statusDialog.nextActive
        ? await adminApi.unblockUser(user.user_id)
        : await adminApi.blockUser(user.user_id, reason.trim() || undefined);

      if (data?.user) {
        setUser(data.user);
      }

      setMessage(t(statusDialog.nextActive ? 'admin.users.unblockedSuccess' : 'admin.users.blockedSuccess'));
      setStatusDialog(null);
      setReason('');
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_user_status_update_failed', { user_id: user.user_id, message: text });
      setStatusDialog(null);
      setError(text);
    } finally {
      setBusy('');
    }
  }

  async function confirmRoleChange() {
    if (!user || !roleDraft || roleDraft === user.role || busy) {
      return;
    }

    setBusy('role');
    setError('');
    setMessage('');

    try {
      const { data } = await adminApi.updateUserRole(user.user_id, roleDraft.toUpperCase());
      const updated = data?.user;

      if (updated) {
        setUser(updated);
        setRoleDraft(updated.role);
      }

      setMessage(t('admin.users.roleSuccess'));
      setRoleDialogOpen(false);

      if (updated && Number(id) === currentUser?.user_id && updated.role !== 'admin') {
        await refreshUser();
        navigate('/');
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_user_role_update_failed', { user_id: user.user_id, message: text });
      setRoleDialogOpen(false);
      setError(text);
    } finally {
      setBusy('');
    }
  }

  if (loading) {
    return <LoadingState>{t('admin.users.loadingDetails')}</LoadingState>;
  }

  if (error && !user) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.users.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/users">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{error}</Alert>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.users.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/users">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{t('api.userNotFound')}</Alert>
      </section>
    );
  }

  const isSelf = user.user_id === currentUser?.user_id;
  const isBlocked = user.is_active === false;
  const roleChanged = Boolean(roleDraft) && roleDraft !== user.role;
  const contacts = user.contacts || {};

  return (
    <section className="stack">
      <PageHeader
        title={user.name}
        description={user.email}
        actions={<Link className="button secondary" to="/admin/users">{t('admin.common.back')}</Link>}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      <div className="panel dashboard-card stack">
        <div className="profile-summary--with-avatar">
          <Avatar user={user} name={user.name} size="lg" />
          <div>
            <h2 className="admin-detail-title">
              {user.name}
              {isSelf ? ` (${t('admin.users.selfBadge')})` : ''}
            </h2>
            <div className="badge-row">
              <StatusBadge>{roleLabel(user.role, t)}</StatusBadge>
              <StatusBadge tone={userStatusTone(user)}>{userStatusLabel(user, t)}</StatusBadge>
            </div>
          </div>
        </div>

        <div className="admin-detail-grid">
          <div>
            <span className="admin-detail-label">{t('common.email')}</span>
            <span>{user.email}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.users.emailVerified')}</span>
            <span>{user.email_verified ? t('admin.common.yes') : t('admin.common.no')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.users.onboardingCompleted')}</span>
            <span>{user.onboarding_completed ? t('admin.common.yes') : t('admin.common.no')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.users.created')}</span>
            <span>{formatDateTime(user.created_at, locale) || t('common.invalidDate')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.users.updated')}</span>
            <span>{formatDateTime(user.updated_at, locale) || t('common.invalidDate')}</span>
          </div>
          {isBlocked ? (
            <>
              <div>
                <span className="admin-detail-label">{t('admin.users.blockedAtLabel')}</span>
                <span>{formatDateTime(user.blocked_at, locale) || t('admin.common.notAvailable')}</span>
              </div>
              <div>
                <span className="admin-detail-label">{t('admin.users.blockedReason')}</span>
                <span>{user.blocked_reason || t('admin.common.notAvailable')}</span>
              </div>
            </>
          ) : null}
        </div>

        {user.bio ? (
          <div>
            <span className="admin-detail-label">{t('admin.users.bio')}</span>
            <p className="muted">{user.bio}</p>
          </div>
        ) : null}

        {user.github_username ? (
          <div>
            <span className="admin-detail-label">{t('admin.users.github')}</span>
            <div>
              <GitHubLink username={user.github_username} />
            </div>
          </div>
        ) : null}

        <div>
          <span className="admin-detail-label">{t('admin.users.contacts')}</span>
          <div className="meta-list">
            <span>{t('admin.users.phone')}: {contacts.phone || t('admin.common.notAvailable')}</span>
            <span>{t('admin.users.telegram')}: {contacts.telegram || t('admin.common.notAvailable')}</span>
            <span>{t('admin.users.otherContact')}: {contacts.other || t('admin.common.notAvailable')}</span>
          </div>
        </div>
      </div>

      <div className="split-grid">
        <div className="panel dashboard-card stack">
          <h2>{t('admin.users.status')}</h2>
          <div className="meta-list">
            <StatusBadge tone={userStatusTone(user)}>{userStatusLabel(user, t)}</StatusBadge>
          </div>
          {isSelf && !isBlocked ? (
            <p className="muted">{t('admin.users.cannotBlockSelf')}</p>
          ) : null}
          <div>
            <button
              type="button"
              className={`button ${isBlocked ? 'secondary' : 'danger'}`}
              onClick={() => openStatusDialog(isBlocked)}
              disabled={busy === 'status' || (isSelf && !isBlocked)}
            >
              {isBlocked ? t('admin.users.unblock') : t('admin.users.block')}
            </button>
          </div>
        </div>

        <div className="panel dashboard-card stack">
          <h2>{t('admin.users.role')}</h2>
          <Field label={t('admin.users.roleLabel')} hint={t('admin.users.roleHint')}>
            <select
              value={roleDraft}
              onChange={(event) => setRoleDraft(event.target.value)}
              disabled={busy === 'role'}
            >
              {ADMIN_ROLES.map((roleValue) => (
                <option key={roleValue} value={roleValue}>
                  {roleLabel(roleValue, t)}
                </option>
              ))}
            </select>
          </Field>
          {isSelf && roleChanged && roleDraft !== 'admin' ? (
            <Alert type="info">{t('admin.users.roleSelfWarning')}</Alert>
          ) : null}
          <div>
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (!roleChanged) {
                  setError(t('admin.users.roleUnchanged'));
                  return;
                }

                setError('');
                setMessage('');
                setRoleDialogOpen(true);
              }}
              disabled={busy === 'role' || !roleDraft}
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      </div>

      <div className="panel dashboard-card stack">
        <h2>{t('admin.users.activity')}</h2>
        <div className="stats-grid">
          {ACTIVITY_STATS.map((stat) => (
            <div className="stat-item" key={stat.key}>
              <span className="stat-item-value">{activity?.[stat.key] ?? 0}</span>
              <span className="stat-item-label">{t(stat.labelKey)}</span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(statusDialog)}
        title={t(statusDialog?.nextActive ? 'admin.users.unblockTitle' : 'admin.users.blockTitle')}
        description={t(statusDialog?.nextActive ? 'admin.users.unblockDescription' : 'admin.users.blockDescription', {
          name: user.name,
        })}
        confirmLabel={t(statusDialog?.nextActive ? 'admin.users.unblock' : 'admin.users.block')}
        confirmVariant={statusDialog?.nextActive ? 'primary' : 'danger'}
        busy={busy === 'status'}
        onConfirm={confirmStatusChange}
        onCancel={() => {
          if (busy !== 'status') {
            setStatusDialog(null);
            setReason('');
          }
        }}
      >
        {statusDialog && !statusDialog.nextActive ? (
          <Field label={t('admin.users.blockReason')}>
            <textarea
              rows={3}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('admin.common.reasonPlaceholder')}
            />
          </Field>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={roleDialogOpen}
        title={t('admin.users.roleConfirmTitle')}
        description={t('admin.users.roleConfirmDescription', {
          name: user.name,
          from: roleLabel(user.role, t),
          to: roleLabel(roleDraft, t),
        })}
        confirmLabel={t('common.save')}
        confirmVariant="primary"
        busy={busy === 'role'}
        onConfirm={confirmRoleChange}
        onCancel={() => {
          if (busy !== 'role') {
            setRoleDialogOpen(false);
          }
        }}
      >
        {isSelf && roleDraft !== 'admin' ? (
          <Alert type="error">{t('admin.users.roleSelfWarning')}</Alert>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

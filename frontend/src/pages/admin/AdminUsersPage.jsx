import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import Avatar from '../../components/Avatar.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState, LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useTranslation } from '../../hooks/useTranslation';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { formatDateTime } from '../../utils/data';
import { roleLabel } from '../../utils/labels';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../../utils/pagination';
import {
  ADMIN_ROLES,
  buildQueryParams,
  normalizeAdminListResponse,
  userStatusLabel,
  userStatusTone,
} from '../../utils/admin';
import { logger } from '../../utils/logger';

const SORT_VALUES = ['newest', 'oldest', 'name_asc', 'name_desc'];

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { t, locale } = useTranslation();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('admin.users.sortNewest') },
    { value: 'oldest', label: t('admin.users.sortOldest') },
    { value: 'name_asc', label: t('admin.users.sortNameAsc') },
    { value: 'name_desc', label: t('admin.users.sortNameDesc') },
  ]), [t]);

  async function loadUsers({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const { data } = await adminApi.users(buildQueryParams({
        q: debouncedSearch,
        role: role || undefined,
        status,
        sort,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      }));
      const {
        items,
        pagination: nextPagination,
        nextOffset,
      } = normalizeAdminListResponse(data, 'users');

      setUsers(items);
      setPagination(nextPagination);

      if (nextOffset !== null) {
        setOffset(nextOffset);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_users_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadUsers();
  }, [debouncedSearch, role, status, sort, offset, t]);

  function handleSearchChange(value) {
    setSearch(value);
    setOffset(0);
  }

  function handleRoleChange(value) {
    setRole(value);
    setOffset(0);
  }

  function handleStatusChange(value) {
    setStatus(value);
    setOffset(0);
  }

  function handleSortChange(value) {
    setSort(value);
    setOffset(0);
  }

  function openStatusDialog(targetUser) {
    setError('');
    setMessage('');
    setReason('');
    setDialog({
      user: targetUser,
      nextActive: targetUser.is_active === false,
    });
  }

  async function confirmStatusChange() {
    if (!dialog || busy) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const { data } = dialog.nextActive
        ? await adminApi.unblockUser(dialog.user.user_id)
        : await adminApi.blockUser(dialog.user.user_id, reason.trim() || undefined);

      if (data?.user) {
        setUsers((current) => current.map((entry) => (
          entry.user_id === data.user.user_id ? data.user : entry
        )));
      }

      setMessage(t(dialog.nextActive ? 'admin.users.unblockedSuccess' : 'admin.users.blockedSuccess'));
      setDialog(null);
      setReason('');
      await loadUsers({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_user_status_update_failed', {
        user_id: dialog.user.user_id,
        message: text,
      });
      setDialog(null);
      setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('admin.users.title')}
        description={t('admin.users.description')}
      />

      <div className="panel dashboard-card form-grid admin-filters">
        <Field label={t('common.search')}>
          <input
            type="search"
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder={t('admin.users.searchPlaceholder')}
          />
        </Field>
        <Field label={t('admin.users.roleFilter')}>
          <select value={role} onChange={(event) => handleRoleChange(event.target.value)}>
            <option value="">{t('admin.common.all')}</option>
            {ADMIN_ROLES.map((roleValue) => (
              <option key={roleValue} value={roleValue}>
                {roleLabel(roleValue, t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('admin.users.statusFilter')}>
          <select value={status} onChange={(event) => handleStatusChange(event.target.value)}>
            <option value="all">{t('admin.users.statusAll')}</option>
            <option value="active">{t('admin.users.statusActive')}</option>
            <option value="blocked">{t('admin.users.statusBlocked')}</option>
          </select>
        </Field>
        <Field label={t('common.sort')}>
          <select value={sort} onChange={(event) => handleSortChange(event.target.value)}>
            {SORT_VALUES.map((value) => {
              const option = sortOptions.find((entry) => entry.value === value);
              return (
                <option key={value} value={value}>
                  {option?.label || value}
                </option>
              );
            })}
          </select>
        </Field>
      </div>

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading ? (
        <LoadingState>{t('admin.users.loading')}</LoadingState>
      ) : users.length ? (
        <div className="table-list">
          {users.map((entry) => {
            const isSelf = entry.user_id === currentUser?.user_id;
            const isBlocked = entry.is_active === false;
            const blockDisabled = isSelf && !isBlocked;

            return (
              <article className="table-row admin-row" key={entry.user_id}>
                <div className="admin-row-main">
                  <div className="person-row">
                    <Avatar user={entry} name={entry.name} size="md" />
                    <div>
                      <div className="admin-row-title">
                        <Link className="user-link-name" to={`/admin/users/${entry.user_id}`}>
                          {entry.name}
                        </Link>
                        {isSelf ? (
                          <StatusBadge>{t('admin.users.selfBadge')}</StatusBadge>
                        ) : null}
                        <StatusBadge>{roleLabel(entry.role, t)}</StatusBadge>
                        <StatusBadge tone={userStatusTone(entry)}>
                          {userStatusLabel(entry, t)}
                        </StatusBadge>
                      </div>
                      <div className="meta-list">
                        <span>{entry.email}</span>
                        <span>
                          {t('admin.users.joined', {
                            date: formatDateTime(entry.created_at, locale) || t('common.invalidDate'),
                          })}
                        </span>
                        {isBlocked && entry.blocked_at ? (
                          <span>
                            {t('admin.users.blockedAt', {
                              date: formatDateTime(entry.blocked_at, locale) || t('common.invalidDate'),
                            })}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="button-row admin-row-actions">
                  <Link className="button secondary" to={`/admin/users/${entry.user_id}`}>
                    {t('admin.users.viewDetails')}
                  </Link>
                  <button
                    type="button"
                    className={`button ${isBlocked ? 'secondary' : 'danger'}`}
                    onClick={() => openStatusDialog(entry)}
                    disabled={blockDisabled}
                    title={blockDisabled ? t('admin.users.cannotBlockSelf') : undefined}
                  >
                    {isBlocked ? t('admin.users.unblock') : t('admin.users.block')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('admin.users.emptyTitle')}>
          {t('admin.users.emptyDescription')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={t(dialog?.nextActive ? 'admin.users.unblockTitle' : 'admin.users.blockTitle')}
        description={t(dialog?.nextActive ? 'admin.users.unblockDescription' : 'admin.users.blockDescription', {
          name: dialog?.user?.name || '',
        })}
        confirmLabel={t(dialog?.nextActive ? 'admin.users.unblock' : 'admin.users.block')}
        confirmVariant={dialog?.nextActive ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={confirmStatusChange}
        onCancel={() => {
          if (!busy) {
            setDialog(null);
            setReason('');
          }
        }}
      >
        {dialog && !dialog.nextActive ? (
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
    </section>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Pagination from '../components/Pagination.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { notificationApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { asArray, formatDateTime } from '../utils/data';
import { emitNotificationsChanged, localizeNotification } from '../utils/notifications';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { logger } from '../utils/logger';

const FILTERS = ['all', 'unread', 'read'];

export default function NotificationsPage() {
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadNotifications({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const { data } = await notificationApi.list({
        status: filter,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      });
      const nextItems = asArray(data?.notifications);
      const nextPagination = normalizePagination(data?.pagination);

      setItems(nextItems);
      setPagination(nextPagination);
      setUnreadCount(Number(data?.unread_count) || 0);

      if (nextItems.length === 0 && nextPagination.total > 0 && offset > 0) {
        setOffset(Math.max(
          0,
          Math.floor((nextPagination.total - 1) / nextPagination.limit) * nextPagination.limit,
        ));
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notifications_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [filter, offset, t]);

  useEffect(() => {
    function handleChanged(event) {
      if (event?.detail?.source === 'notifications-page') {
        return;
      }

      loadNotifications({ silent: true });
    }

    window.addEventListener('notifications:changed', handleChanged);

    return () => {
      window.removeEventListener('notifications:changed', handleChanged);
    };
  }, [filter, offset, t]);

  async function markNotificationRead(notification) {
    if (notification.read || busyId) {
      return;
    }

    setError('');
    setMessage('');
    setBusyId(notification.notification_id);

    try {
      const { data } = await notificationApi.markRead(notification.notification_id);
      const updated = data?.notification || { ...notification, read: true };

      setItems((current) => current.map((item) => (
        item.notification_id === notification.notification_id ? updated : item
      )));
      setUnreadCount((current) => Math.max(0, current - 1));
      setMessage(t('notifications.markedRead'));
      emitNotificationsChanged('notifications-page');
      await loadNotifications({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notification_mark_read_failed', {
        notification_id: notification.notification_id,
        message: text,
      });
      setError(text);
    } finally {
      setBusyId(null);
    }
  }

  async function markAllRead() {
    if (markingAll || !unreadCount) {
      return;
    }

    setError('');
    setMessage('');
    setMarkingAll(true);

    try {
      await notificationApi.markAllRead();
      setMessage(t('notifications.allMarkedRead'));
      emitNotificationsChanged('notifications-page');
      await loadNotifications({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notifications_mark_all_failed', { message: text });
      setError(text);
    } finally {
      setMarkingAll(false);
    }
  }

  async function openNotification(notification) {
    const text = localizeNotification(notification, t, locale);

    if (!text.link) {
      return;
    }

    setError('');

    if (!notification.read) {
      setBusyId(notification.notification_id);

      try {
        await notificationApi.markRead(notification.notification_id);
        setUnreadCount((current) => Math.max(0, current - 1));
        emitNotificationsChanged('notifications-page');
      } catch (err) {
        const apiText = getApiError(err, t);
        logger.error('notification_open_failed', {
          notification_id: notification.notification_id,
          message: apiText,
        });
        setError(apiText);
      } finally {
        setBusyId(null);
      }
    }

    navigate(text.link);
  }

  async function deleteNotification() {
    if (!deleteTarget || deleting) {
      return;
    }

    setError('');
    setMessage('');
    setDeleting(true);

    try {
      await notificationApi.remove(deleteTarget.notification_id);
      setMessage(t('notifications.deleted'));
      emitNotificationsChanged('notifications-page');
      setDeleteTarget(null);
      await loadNotifications({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notification_delete_failed', {
        notification_id: deleteTarget.notification_id,
        message: text,
      });
      setDeleteTarget(null);
      setError(text);
    } finally {
      setDeleting(false);
    }
  }

  function changeFilter(nextFilter) {
    setFilter(nextFilter);
    setOffset(0);
    setMessage('');
  }

  const emptyDescription = filter === 'unread'
    ? t('notifications.emptyUnread')
    : filter === 'read'
      ? t('notifications.emptyRead')
      : t('notifications.emptyAll');

  return (
    <section className="stack">
      <PageHeader
        title={t('notifications.title')}
        description={t('notifications.description')}
        actions={(
          <button
            type="button"
            className="button primary"
            onClick={markAllRead}
            disabled={!unreadCount || markingAll}
          >
            {markingAll ? t('notifications.markingAllRead') : t('notifications.markAllRead')}
          </button>
        )}
      />

      <div className="panel dashboard-card notifications-toolbar">
        <div
          className="filter-tabs"
          role="tablist"
          aria-label={t('notifications.filters.label')}
        >
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`filter-tab ${filter === key ? 'is-active' : ''}`.trim()}
              onClick={() => changeFilter(key)}
            >
              {t(`notifications.filters.${key}`)}
            </button>
          ))}
        </div>
        <span className="muted">
          {t('notifications.unreadCount', { count: unreadCount })}
        </span>
      </div>

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading ? (
        <LoadingState>{t('notifications.loading')}</LoadingState>
      ) : items.length ? (
        <div className="stack">
          {items.map((notification) => {
            const text = localizeNotification(notification, t, locale);
            const isBusy = busyId === notification.notification_id;

            return (
              <article
                className={`card notification-card ${notification.read ? '' : 'notification-card--unread'}`.trim()}
                key={notification.notification_id}
              >
                <div className="card-header">
                  <div className="notification-card-body">
                    <div className="notification-card-title-row">
                      {!notification.read ? (
                        <span className="notification-unread-dot" aria-hidden="true" />
                      ) : null}
                      <h2>{text.title}</h2>
                    </div>
                    <p className="muted notification-message">{text.message}</p>
                  </div>
                  <div className="notification-card-meta">
                    <span className="notification-state">
                      {t(notification.read ? 'notifications.stateRead' : 'notifications.stateUnread')}
                    </span>
                    <span className="notification-date">
                      {formatDateTime(notification.created_at, locale) || t('common.invalidDate')}
                    </span>
                  </div>
                </div>

                <div className="button-row">
                  {text.link ? (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => openNotification(notification)}
                      disabled={isBusy}
                    >
                      {t('notifications.open')}
                    </button>
                  ) : null}
                  {!notification.read ? (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => markNotificationRead(notification)}
                      disabled={isBusy || markingAll}
                    >
                      {isBusy ? t('common.loading') : t('notifications.markRead')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button danger"
                    onClick={() => setDeleteTarget(notification)}
                    disabled={isBusy}
                  >
                    {t('notifications.delete')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('notifications.emptyTitle')}>
          {emptyDescription}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('notifications.deleteTitle')}
        description={t('notifications.deleteDescription')}
        confirmLabel={t('notifications.delete')}
        busy={deleting}
        onConfirm={deleteNotification}
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
          }
        }}
      />
    </section>
  );
}

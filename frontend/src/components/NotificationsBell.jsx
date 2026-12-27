import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Alert from './Alert.jsx';
import { getApiError } from '../api/client';
import { notificationApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { asArray, formatDateTime } from '../utils/data';
import { emitNotificationsChanged, localizeNotification } from '../utils/notifications';
import { logger } from '../utils/logger';

const POLL_INTERVAL = 30000;
const RECENT_LIMIT = 6;

export default function NotificationsBell() {
  const { user } = useAuth();
  const { t, locale } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const loadUnread = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      const { data } = await notificationApi.unreadCount();
      setUnreadCount(Number(data?.unread_count) || 0);
    } catch (err) {
      logger.warn('notifications_unread_load_failed', { message: getApiError(err, t) });
    }
  }, [user, t]);

  const loadRecent = useCallback(async () => {
    if (!user) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const { data } = await notificationApi.list({
        limit: RECENT_LIMIT,
        offset: 0,
        status: 'all',
      });
      setItems(asArray(data?.notifications));

      if (typeof data?.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notifications_recent_load_failed', { message: text });
      setError(text);
    } finally {
      setLoading(false);
    }
  }, [user, t]);

  useEffect(() => {
    setOpen(false);
    setError('');
  }, [pathname]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setItems([]);
      setOpen(false);
      return undefined;
    }

    loadUnread();
    const interval = window.setInterval(loadUnread, POLL_INTERVAL);

    function handleChanged() {
      loadUnread();

      if (openRef.current) {
        loadRecent();
      }
    }

    window.addEventListener('notifications:changed', handleChanged);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('notifications:changed', handleChanged);
    };
  }, [user, loadUnread, loadRecent]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleMouseDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function toggleOpen() {
    if (!open) {
      loadRecent();
    }

    setOpen((current) => !current);
  }

  async function openNotification(notification) {
    setError('');
    setBusyId(notification.notification_id);

    try {
      if (!notification.read) {
        const { data } = await notificationApi.markRead(notification.notification_id);
        const updated = data?.notification || { ...notification, read: true };
        setItems((current) => current.map((item) => (
          item.notification_id === notification.notification_id ? updated : item
        )));
        setUnreadCount((current) => Math.max(0, current - 1));
        emitNotificationsChanged('notifications-bell');
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notification_open_failed', {
        notification_id: notification.notification_id,
        message: text,
      });
      setError(text);
    } finally {
      setBusyId(null);
    }

    const link = localizeNotification(notification, t, locale).link;
    setOpen(false);

    if (link) {
      navigate(link);
    }
  }

  async function markAllRead() {
    setError('');
    setMarkingAll(true);

    try {
      await notificationApi.markAllRead();
      setUnreadCount(0);
      setItems((current) => current.map((item) => ({
        ...item,
        read: true,
        read_at: item.read_at || new Date().toISOString(),
      })));
      emitNotificationsChanged('notifications-bell');
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('notifications_mark_all_failed', { message: text });
      setError(text);
    } finally {
      setMarkingAll(false);
    }
  }

  if (!user) {
    return null;
  }

  return (
    <div className="notification-bell" ref={containerRef}>
      <button
        type="button"
        className="notification-bell-button"
        onClick={toggleOpen}
        aria-label={t('notifications.bellLabel')}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <span aria-hidden="true">🔔</span>
        {unreadCount > 0 ? (
          <span className="notification-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="notification-dropdown panel" role="menu">
          <div className="notification-dropdown-header">
            <strong>{t('notifications.recentTitle')}</strong>
            <button
              type="button"
              className="button secondary notification-mark-all"
              onClick={markAllRead}
              disabled={!unreadCount || markingAll}
            >
              {markingAll ? t('notifications.markingAllRead') : t('notifications.markAllRead')}
            </button>
          </div>

          <Alert type="error">{error}</Alert>

          {loading ? (
            <p className="muted">{t('notifications.loadingRecent')}</p>
          ) : items.length ? (
            <ul className="notification-dropdown-list">
              {items.map((notification) => {
                const text = localizeNotification(notification, t, locale);

                return (
                  <li key={notification.notification_id}>
                    <button
                      type="button"
                      className={`notification-dropdown-item ${notification.read ? '' : 'is-unread'}`}
                      onClick={() => openNotification(notification)}
                      disabled={busyId === notification.notification_id}
                      role="menuitem"
                    >
                      <span className="notification-dropdown-title">{text.title}</span>
                      <span className="notification-dropdown-message">{text.message}</span>
                      <span className="notification-dropdown-date">
                        {formatDateTime(notification.created_at, locale) || t('common.invalidDate')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{t('notifications.emptyRecent')}</p>
          )}

          <Link
            className="button secondary notification-view-all"
            to="/notifications"
            onClick={() => setOpen(false)}
          >
            {t('notifications.viewAll')}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

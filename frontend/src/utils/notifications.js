import { formatDateTime } from './data';
import { statusLabel } from './labels';

export function notificationLink(notification) {
  const link = typeof notification?.link === 'string' ? notification.link.trim() : '';

  if (!link || !link.startsWith('/') || link.startsWith('//')) {
    return null;
  }

  return link;
}

export function emitNotificationsChanged(source = 'ui') {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(new CustomEvent('notifications:changed', {
    detail: { source },
  }));
}

export function localizeNotification(notification, t, locale) {
  const type = String(notification?.type || '');
  const baseKey = `notifications.types.${type}`;
  const titleKey = `${baseKey}.title`;
  const messageKey = `${baseKey}.message`;
  const rawTitle = type ? t(titleKey) : titleKey;
  const rawMessage = type ? t(messageKey) : messageKey;
  const data = notification?.data && typeof notification.data === 'object'
    ? notification.data
    : {};
  const date = data.date
    ? (formatDateTime(data.date, locale) || t('notifications.dateUnknown'))
    : t('notifications.dateUnknown');
  const recommendation = data.recommendation
    ? statusLabel(data.recommendation, t)
    : '';
  const params = {
    candidate: data.candidate_name || t('common.unknownCandidate'),
    vacancy: data.vacancy_title || t('notifications.fallbackVacancy'),
    project: data.project_name || t('notifications.fallbackProject'),
    role: data.role_in_project || '',
    round: data.round_number || '',
    date,
    score: data.score ?? '',
    recommendation,
  };

  return {
    title: rawTitle !== titleKey
      ? rawTitle
      : (notification?.title || t('notifications.fallbackTitle')),
    message: rawMessage !== messageKey
      ? t(messageKey, params)
      : (notification?.message || ''),
    link: notificationLink(notification),
  };
}

import { asArray } from './data';
import { normalizePagination } from './pagination';

export const ADMIN_ROLES = ['candidate', 'interviewer', 'project_manager', 'admin'];

export function buildQueryParams(params = {}) {
  return Object.entries(params).reduce((result, [key, value]) => {
    if (value === undefined || value === null) {
      return result;
    }

    const nextValue = typeof value === 'string' ? value.trim() : value;

    if (nextValue !== '') {
      result[key] = nextValue;
    }

    return result;
  }, {});
}

export function normalizeAdminListResponse(data, key) {
  const items = asArray(data?.[key]);
  const pagination = normalizePagination(data?.pagination);
  let nextOffset = null;

  if (items.length === 0 && pagination.total > 0 && pagination.offset > 0) {
    nextOffset = Math.max(
      0,
      Math.floor((pagination.total - 1) / pagination.limit) * pagination.limit,
    );
  }

  return { items, pagination, nextOffset };
}

export function moderationLabel(status, t) {
  const normalized = String(status || 'visible').toLowerCase();

  return normalized === 'hidden'
    ? t('admin.moderation.hidden')
    : t('admin.moderation.visible');
}

export function moderationTone(status) {
  return String(status || '').toLowerCase() === 'hidden' ? 'danger' : 'success';
}

export function userStatusLabel(user, t) {
  return user?.is_active === false
    ? t('admin.users.statusBlocked')
    : t('admin.users.statusActive');
}

export function userStatusTone(user) {
  return user?.is_active === false ? 'danger' : 'success';
}

export const DEFAULT_PAGE_LIMIT = 20;

export function normalizePagination(pagination, fallbackLimit = DEFAULT_PAGE_LIMIT) {
  const limit = Number.isInteger(pagination?.limit) && pagination.limit > 0
    ? pagination.limit
    : fallbackLimit;
  const offset = Number.isInteger(pagination?.offset) && pagination.offset >= 0
    ? pagination.offset
    : 0;
  const total = Number.isInteger(pagination?.total) && pagination.total >= 0
    ? pagination.total
    : 0;

  return {
    limit,
    offset,
    total,
    hasMore: typeof pagination?.hasMore === 'boolean'
      ? pagination.hasMore
      : offset + limit < total,
  };
}

export function getPaginationRange(pagination) {
  const normalized = normalizePagination(pagination);

  if (normalized.total === 0 || normalized.offset >= normalized.total) {
    return {
      ...normalized,
      from: 0,
      to: 0,
    };
  }

  const from = normalized.offset + 1;
  const to = Math.min(normalized.offset + normalized.limit, normalized.total);

  return {
    ...normalized,
    from,
    to,
  };
}

export function getNextOffset(pagination) {
  const normalized = normalizePagination(pagination);
  return normalized.hasMore ? normalized.offset + normalized.limit : normalized.offset;
}

export function getPreviousOffset(pagination) {
  const normalized = normalizePagination(pagination);
  return Math.max(0, normalized.offset - normalized.limit);
}

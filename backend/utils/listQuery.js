const { parseTagList } = require('./tags');

const SORT_SPECS = {
  newest: { field: 'created_at', order: 'desc' },
  oldest: { field: 'created_at', order: 'asc' },
  title_asc: { field: 'title', order: 'asc' },
  title_desc: { field: 'title', order: 'desc' },
  name_asc: { field: 'name', order: 'asc' },
  name_desc: { field: 'name', order: 'desc' },
  updated_newest: { field: 'updated_at', order: 'desc' },
  date_asc: { field: 'date', order: 'asc' },
  date_desc: { field: 'date', order: 'desc' },
};

const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;
const DEFAULT_PAGE_OFFSET = 0;

function parseNonNegativeInteger(raw) {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  }

  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    return null;
  }

  const value = Number(raw.trim());
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function parsePagination(input = {}, options = {}) {
  const defaultLimit = options.defaultLimit || DEFAULT_PAGE_LIMIT;
  const maxLimit = options.maxLimit || MAX_PAGE_LIMIT;
  const errors = [];
  let limit = defaultLimit;
  let offset = DEFAULT_PAGE_OFFSET;

  if (input.limit !== undefined && input.limit !== null && input.limit !== '') {
    const parsedLimit = parseNonNegativeInteger(input.limit);

    if (parsedLimit === null || parsedLimit < 1) {
      errors.push('limit must be a positive integer');
    } else {
      limit = Math.min(parsedLimit, maxLimit);
    }
  }

  if (input.offset !== undefined && input.offset !== null && input.offset !== '') {
    const parsedOffset = parseNonNegativeInteger(input.offset);

    if (parsedOffset === null) {
      errors.push('offset must be a non-negative integer');
    } else {
      offset = parsedOffset;
    }
  }

  return { errors, limit, offset };
}

function parseListQuery(query = {}, options = {}) {
  const defaultSort = options.defaultSort || 'newest';
  const requestedSort = query.sort === undefined || query.sort === null || query.sort === ''
    ? null
    : String(query.sort).trim().toLowerCase();
  const sortInvalid = Boolean(requestedSort && !SORT_SPECS[requestedSort]);
  const sort = requestedSort && SORT_SPECS[requestedSort] ? requestedSort : defaultSort;
  const pagination = parsePagination(query, options);
  const rawProjectId = query.project_id ?? query.projectId;
  let projectId;
  let projectIdInvalid = false;

  if (rawProjectId !== undefined && rawProjectId !== null && rawProjectId !== '') {
    const parsedProjectId = parseNonNegativeInteger(rawProjectId);

    if (parsedProjectId === null || parsedProjectId < 1) {
      projectIdInvalid = true;
    } else {
      projectId = parsedProjectId;
    }
  }

  return {
    q: String(query.q || query.query || '').trim(),
    sort,
    sortInvalid,
    tags: parseTagList(query.tags || query.tag),
    status: query.status ? String(query.status).trim().toUpperCase() : undefined,
    projectId,
    projectIdInvalid,
    limit: pagination.limit,
    offset: pagination.offset,
    paginationErrors: pagination.errors,
  };
}

function buildPrismaOrderBy(sortKey, fieldMap = {}, tieBreakerField = 'id') {
  const spec = SORT_SPECS[sortKey] || SORT_SPECS.newest;
  const field = fieldMap[spec.field] || spec.field;
  const orderBy = [{ [field]: spec.order }];

  if (tieBreakerField && tieBreakerField !== field) {
    orderBy.push({ [tieBreakerField]: spec.order === 'asc' ? 'asc' : 'desc' });
  }

  return orderBy;
}

function buildPaginationMeta(total, limit, offset, itemCount) {
  return {
    limit,
    offset,
    total,
    hasMore: offset + itemCount < total,
  };
}

function sortArray(items, sortKey, accessors = {}) {
  const spec = SORT_SPECS[sortKey] || SORT_SPECS.newest;
  const getValue = accessors[spec.field] || ((item) => item?.[spec.field]);

  return [...items].sort((left, right) => {
    const leftValue = getValue(left);
    const rightValue = getValue(right);

    if (leftValue === rightValue) {
      return 0;
    }

    if (leftValue === null || leftValue === undefined) {
      return 1;
    }

    if (rightValue === null || rightValue === undefined) {
      return -1;
    }

    if (leftValue < rightValue) {
      return spec.order === 'asc' ? -1 : 1;
    }

    return spec.order === 'asc' ? 1 : -1;
  });
}

module.exports = {
  SORT_SPECS,
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  DEFAULT_PAGE_OFFSET,
  parsePagination,
  parseTagList,
  parseListQuery,
  buildPrismaOrderBy,
  buildPaginationMeta,
  sortArray,
};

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

function parseTagList(value) {
  if (!value) {
    return [];
  }

  const raw = Array.isArray(value) ? value : String(value).split(',');

  return [...new Set(
    raw
      .map((entry) => String(entry).trim().toLowerCase())
      .filter(Boolean),
  )];
}

function parseListQuery(query = {}, options = {}) {
  const defaultSort = options.defaultSort || 'newest';
  const sortKey = String(query.sort || defaultSort).trim().toLowerCase();
  const sort = SORT_SPECS[sortKey] ? sortKey : defaultSort;

  return {
    q: String(query.q || query.query || '').trim(),
    sort,
    tags: parseTagList(query.tags || query.tag),
    status: query.status ? String(query.status).trim().toUpperCase() : undefined,
    projectId: query.project_id || query.projectId
      ? Number(query.project_id || query.projectId)
      : undefined,
  };
}

function buildPrismaOrderBy(sortKey, fieldMap = {}) {
  const spec = SORT_SPECS[sortKey] || SORT_SPECS.newest;
  const field = fieldMap[spec.field] || spec.field;

  return { [field]: spec.order };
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
  parseTagList,
  parseListQuery,
  buildPrismaOrderBy,
  sortArray,
};

const SORT_OPTIONS = {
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

export function sortItems(items, sortKey, accessors = {}) {
  const spec = SORT_OPTIONS[sortKey] || SORT_OPTIONS.newest;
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

export { SORT_OPTIONS };

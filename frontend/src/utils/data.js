export function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function formatDateTime(value, locale) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString(locale);
}

export function toDateTimeLocalValue(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function compactText(value, fallback = '') {
  if (typeof value !== 'string' || value.trim() === '') {
    return fallback;
  }

  return value;
}

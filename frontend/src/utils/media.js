export function mediaUrl(path) {
  if (!path) {
    return null;
  }

  if (
    path.startsWith('blob:')
    || path.startsWith('http://')
    || path.startsWith('https://')
  ) {
    return path;
  }

  return path.startsWith('/') ? path : `/${path}`;
}

export function initialsFromName(name, fallback = '?') {
  const value = String(name || '').trim();

  if (!value) {
    return fallback;
  }

  const parts = value.split(/\s+/).filter(Boolean);

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

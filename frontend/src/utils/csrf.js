export const CSRF_COOKIE_NAME = 'csrf_token';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function parseCookie(cookieString, name) {
  const source = String(cookieString || '');

  for (const part of source.split(';')) {
    const trimmed = part.trim();

    if (!trimmed) {
      continue;
    }

    const separator = trimmed.indexOf('=');

    if (separator === -1) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();

    if (key !== name) {
      continue;
    }

    const value = trimmed.slice(separator + 1).trim();

    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return '';
}

export function readDocumentCookie(name) {
  if (typeof document === 'undefined') {
    return '';
  }

  return parseCookie(document.cookie, name);
}

export function getCsrfTokenFromCookie() {
  return readDocumentCookie(CSRF_COOKIE_NAME);
}

export function isUnsafeMethod(method) {
  return !SAFE_METHODS.has(String(method || 'GET').toUpperCase());
}

export function clearLegacySessionStorage(storage) {
  if (!storage) {
    return;
  }

  try {
    storage.removeItem('token');
    storage.removeItem('user');
  } catch {
    // Storage can be unavailable in privacy mode.
  }
}

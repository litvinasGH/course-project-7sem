const crypto = require('crypto');
const config = require('./config');

function parseCookies(header) {
  const cookies = {};

  if (!header) {
    return cookies;
  }

  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');

    if (index === -1) {
      continue;
    }

    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();

    if (!name) {
      continue;
    }

    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }

  return cookies;
}

function getCookie(req, name) {
  return parseCookies(req.headers?.cookie)[name];
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value ?? '')}`];
  parts.push(`Path=${options.path || '/'}`);

  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
  }

  if (options.httpOnly) {
    parts.push('HttpOnly');
  }

  if (options.secure) {
    parts.push('Secure');
  }

  parts.push(`SameSite=${options.sameSite || config.cookieSameSite}`);

  return parts.join('; ');
}

function cookieName(cookie) {
  const index = String(cookie).indexOf('=');
  return index === -1 ? String(cookie) : String(cookie).slice(0, index);
}

function appendCookie(res, cookie) {
  const existing = res.getHeader('Set-Cookie');
  const list = existing
    ? (Array.isArray(existing) ? existing : [existing])
    : [];
  const nextName = cookieName(cookie);
  const next = [
    ...list.filter((entry) => cookieName(entry) !== nextName),
    cookie,
  ];
  res.setHeader('Set-Cookie', next);
}

function setCookie(res, name, value, options = {}) {
  appendCookie(res, serializeCookie(name, value, {
    httpOnly: Boolean(options.httpOnly),
    secure: options.secure === undefined ? config.cookieSecure : Boolean(options.secure),
    sameSite: options.sameSite || config.cookieSameSite,
    maxAge: options.maxAge,
    path: options.path || '/',
  }));
}

function clearCookie(res, name, options = {}) {
  setCookie(res, name, '', {
    ...options,
    maxAge: 0,
  });
}

function setAuthCookie(res, token) {
  appendCookie(res, serializeCookie(config.authCookieName, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    maxAge: config.jwtExpiresInSeconds,
  }));
}

function clearAuthCookie(res) {
  appendCookie(res, serializeCookie(config.authCookieName, '', {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    maxAge: 0,
  }));
}

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function setCsrfCookie(res, token = generateCsrfToken()) {
  appendCookie(res, serializeCookie(config.csrfCookieName, token, {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    maxAge: config.jwtExpiresInSeconds,
  }));

  return token;
}

function clearCsrfCookie(res) {
  appendCookie(res, serializeCookie(config.csrfCookieName, '', {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    maxAge: 0,
  }));
}

function getAuthToken(req) {
  const cookieToken = getCookie(req, config.authCookieName);

  if (cookieToken) {
    return cookieToken;
  }

  const header = req.headers?.authorization || '';
  const [type, token] = header.split(' ');

  if (type === 'Bearer' && token) {
    return token;
  }

  return null;
}

module.exports = {
  parseCookies,
  getCookie,
  serializeCookie,
  setCookie,
  clearCookie,
  setAuthCookie,
  clearAuthCookie,
  generateCsrfToken,
  setCsrfCookie,
  clearCsrfCookie,
  getAuthToken,
};

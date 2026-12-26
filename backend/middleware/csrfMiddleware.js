const crypto = require('crypto');
const config = require('../utils/config');
const { getCookie } = require('../utils/cookies');
const AppError = require('../utils/appError');
const { generateCsrfToken, setCsrfCookie } = require('../utils/cookies');

function getCookieCsrfToken(req) {
  return getCookie(req, config.csrfCookieName);
}

function getHeaderCsrfToken(req) {
  const header = req.headers[config.csrfHeaderName] || req.headers['x-csrf-token'];
  return header ? String(header) : '';
}

function tokensMatch(left, right) {
  if (!left || !right) {
    return false;
  }

  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function getAllowedOrigins(req) {
  const origins = new Set();

  try {
    origins.add(new URL(config.frontendUrl).origin);
  } catch {
    // ignore malformed config
  }

  if (config.nodeEnv !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('https://localhost:5173');
    origins.add('http://localhost');
    origins.add('https://localhost');
  }

  return origins;
}

function extractOrigin(value) {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function getOrCreateCsrfToken(req, res) {
  const existing = getCookieCsrfToken(req);

  if (existing) {
    req.csrfToken = existing;
    return existing;
  }

  const token = generateCsrfToken();
  setCsrfCookie(res, token);
  req.csrfToken = token;
  return token;
}

function ensureCsrfCookie(req, res, next) {
  const existing = getCookieCsrfToken(req);

  if (existing) {
    req.csrfToken = existing;
  } else {
    const token = generateCsrfToken();
    setCsrfCookie(res, token);
    req.csrfToken = token;
  }

  if (req.csrfToken) {
    res.setHeader('X-CSRF-Token', req.csrfToken);
  }

  next();
}

function csrfProtection(req, res, next) {
  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);

  if (safeMethod) {
    return next();
  }

  const headerToken = getHeaderCsrfToken(req);
  const cookieToken = getCookieCsrfToken(req);

  if (!tokensMatch(headerToken, cookieToken)) {
    return next(new AppError('Invalid CSRF token', 403));
  }

  const originHeader = req.headers.origin || req.headers.referer;

  if (!originHeader) {
    return next(new AppError('Missing request origin', 403));
  }

  const origin = extractOrigin(originHeader);

  if (!origin) {
    return next(new AppError('Invalid request origin', 403));
  }

  if (!getAllowedOrigins(req).has(origin)) {
    return next(new AppError('Invalid request origin', 403));
  }

  return next();
}

function issueCsrfCookie(res) {
  const token = setCsrfCookie(res, generateCsrfToken());
  res.setHeader('X-CSRF-Token', token);
  return token;
}

module.exports = {
  ensureCsrfCookie,
  csrfProtection,
  issueCsrfCookie,
  getOrCreateCsrfToken,
  tokensMatch,
};

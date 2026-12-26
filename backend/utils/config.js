require('dotenv/config');

const path = require('path');

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }

  return String(value).toLowerCase() !== 'false';
}

function parseNonNegativeInt(value, fallback) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseSameSite(value, fallback = 'Lax') {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'strict') return 'Strict';
  if (normalized === 'none') return 'None';
  if (normalized === 'lax') return 'Lax';
  return fallback;
}

function parseMinutesAsHours(value, fallbackMinutes) {
  if (value === undefined || value === null || value === '') {
    return fallbackMinutes / 60;
  }

  const raw = String(value).trim().toLowerCase();

  if (/^\d+(\.\d+)?$/.test(raw)) {
    return Number(raw) / 60;
  }

  return parseDurationSeconds(raw, fallbackMinutes * 60) / 3600;
}

function parseDurationSeconds(value, fallbackSeconds) {
  if (value === undefined || value === null || value === '') {
    return fallbackSeconds;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(1, Math.floor(value));
  }

  const raw = String(value).trim().toLowerCase();
  const match = raw.match(/^(\d+)\s*(s|m|h|d)?$/);

  if (!match) {
    return fallbackSeconds;
  }

  const amount = Number(match[1]);
  const unit = match[2] || 's';
  const multiplier = unit === 'd' ? 86400 : unit === 'h' ? 3600 : unit === 'm' ? 60 : 1;

  return Math.max(1, amount * multiplier);
}

const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  trustProxyHops: parseNonNegativeInt(process.env.TRUST_PROXY_HOPS, 1),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtExpiresInSeconds: parseDurationSeconds(process.env.JWT_EXPIRES_IN || '7d', 7 * 86400),
  cookieSecure: parseBoolean(process.env.COOKIE_SECURE, true),
  cookieSameSite: parseSameSite(process.env.COOKIE_SAME_SITE, 'Lax'),
  authCookieName: 'auth_token',
  csrfCookieName: 'csrf_token',
  csrfHeaderName: 'x-csrf-token',
  reauthMaxAgeSeconds: parseDurationSeconds(process.env.REAUTH_MAX_AGE_SECONDS || '15m', 15 * 60),
  oauthStateTtlSeconds: parseDurationSeconds(process.env.OAUTH_STATE_TTL_SECONDS || '10m', 10 * 60),
  uploadsDir: process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads'),
  avatarMaxBytes: Number(process.env.AVATAR_MAX_BYTES) || 2 * 1024 * 1024,
  coverMaxBytes: Number(process.env.COVER_MAX_BYTES) || 5 * 1024 * 1024,
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  githubCallbackUrl: process.env.GITHUB_CALLBACK_URL || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || '',
  frontendUrl: process.env.FRONTEND_URL || 'https://localhost:5173',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  smtpFrom: process.env.SMTP_FROM || 'noreply@example.com',
  smtpSecure: process.env.SMTP_SECURE === 'true',
  emailVerificationTtlHours: Number(process.env.EMAIL_VERIFICATION_TTL_HOURS) || 24,
  passwordResetTtlHours: Number(process.env.PASSWORD_RESET_TTL_HOURS) || 2,
  emailChangeTtlHours: parseMinutesAsHours(process.env.EMAIL_CHANGE_TTL_MINUTES, 30),
};

function isSmtpConfigured() {
  return Boolean(config.smtpHost);
}

if (!config.jwtSecret) {
  throw new Error('JWT_SECRET is required');
}

function assertGitHubOAuthConfigured() {
  const AppError = require('./appError');

  if (!config.githubClientId || !config.githubClientSecret || !config.githubCallbackUrl) {
    throw new AppError('GitHub OAuth is not configured', 503);
  }
}

function assertGoogleOAuthConfigured() {
  const AppError = require('./appError');

  if (!config.googleClientId || !config.googleClientSecret || !config.googleCallbackUrl) {
    throw new AppError('Google OAuth is not configured', 503);
  }
}

module.exports = config;
module.exports.parseDurationSeconds = parseDurationSeconds;
module.exports.isSmtpConfigured = isSmtpConfigured;
module.exports.assertGitHubOAuthConfigured = assertGitHubOAuthConfigured;
module.exports.assertGoogleOAuthConfigured = assertGoogleOAuthConfigured;

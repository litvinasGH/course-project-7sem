require('dotenv/config');

const path = require('path');

const config = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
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
module.exports.isSmtpConfigured = isSmtpConfigured;
module.exports.assertGitHubOAuthConfigured = assertGitHubOAuthConfigured;
module.exports.assertGoogleOAuthConfigured = assertGoogleOAuthConfigured;

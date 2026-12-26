const AppError = require('../utils/appError');

let sequence = 0;
const limiters = [];

function createRateLimiter({
  windowMs,
  max,
  keyGenerator,
  message = 'Too many requests. Please try again later.',
  now = () => Date.now(),
}) {
  const entries = new Map();

  function cleanup(timestamp) {
    for (const [key, entry] of entries) {
      if (entry.resetAt <= timestamp) {
        entries.delete(key);
      }
    }
  }

  function middleware(req, res, next) {
    const timestamp = now();
    const key = keyGenerator(req);

    if (!key) {
      return next();
    }

    if (entries.size > 10000) {
      cleanup(timestamp);
    }

    let entry = entries.get(key);

    if (!entry || entry.resetAt <= timestamp) {
      entry = { count: 0, resetAt: timestamp + windowMs };
      entries.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - timestamp) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return next(new AppError(message, 429));
    }

    return next();
  }

  middleware.reset = () => entries.clear();
  middleware.id = ++sequence;
  limiters.push(middleware);

  return middleware;
}

function resetRateLimits() {
  for (const limiter of limiters) {
    limiter.reset();
  }
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function ipKey(req) {
  return clientIp(req);
}

function ipAndEmailKey(req) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  return `${clientIp(req)}:${req.user?.user_id || email || 'anonymous'}`;
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

const loginIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: ipKey,
});

const loginEmailLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => `${clientIp(req)}:${normalizeEmail(req.body?.email)}`,
});

const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: ipKey,
});

const resendVerificationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: ipKey,
});

const resendVerificationEmailLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => `${clientIp(req)}:${normalizeEmail(req.body?.email)}`,
});

const forgotPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: ipKey,
});

const forgotPasswordEmailLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => `${clientIp(req)}:${normalizeEmail(req.body?.email)}`,
});

const resetPasswordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: ipKey,
});

const verifyEmailLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: ipKey,
});

const oauthStartLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyGenerator: ipKey,
});

const oauthCallbackLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: ipKey,
});

const reauthLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: ipAndEmailKey,
});

module.exports = {
  createRateLimiter,
  resetRateLimits,
  clientIp,
  loginIpLimiter,
  loginEmailLimiter,
  registerLimiter,
  resendVerificationLimiter,
  resendVerificationEmailLimiter,
  forgotPasswordLimiter,
  forgotPasswordEmailLimiter,
  resetPasswordLimiter,
  verifyEmailLimiter,
  oauthStartLimiter,
  oauthCallbackLimiter,
  reauthLimiter,
};

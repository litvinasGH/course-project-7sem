const prisma = require('../db');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');
const { getAuthToken } = require('../utils/cookies');
const { verifySessionToken, isRecentAuthTime } = require('../utils/session');

async function resolveSessionUser(token) {
  const payload = verifySessionToken(token);

  if (!payload) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { user_id: payload.user_id },
  });

  if (!user || user.is_active === false) {
    return null;
  }

  return { user, payload };
}

const authenticate = asyncHandler(async (req, res, next) => {
  const token = getAuthToken(req);

  if (!token) {
    throw new AppError('Authentication token is required', 401);
  }

  const resolved = await resolveSessionUser(token);

  if (!resolved) {
    throw new AppError('Invalid or expired token', 401);
  }

  req.auth = {
    user_id: resolved.user.user_id,
    role: resolved.user.role,
    auth_time: resolved.payload.auth_time,
    token,
  };
  req.user = resolved.user;

  next();
});

function isRecentSession(req) {
  return Boolean(req.auth && isRecentAuthTime(req.auth.auth_time));
}

function requireRecentAuth(req) {
  if (!isRecentSession(req)) {
    throw new AppError('Recent re-authentication is required', 403);
  }
}

function requireRecentAuthMiddleware(req, res, next) {
  try {
    requireRecentAuth(req);
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  authenticate,
  resolveSessionUser,
  isRecentSession,
  requireRecentAuth,
  requireRecentAuthMiddleware,
};

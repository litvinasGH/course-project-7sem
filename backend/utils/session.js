const jwt = require('jsonwebtoken');
const config = require('./config');

function createSessionToken(user, authTime = Math.floor(Date.now() / 1000)) {
  return jwt.sign(
    {
      user_id: user.user_id,
      role: user.role,
      auth_time: authTime,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn },
  );
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);

    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const userId = Number(payload.user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return null;
    }

    return {
      ...payload,
      user_id: userId,
      auth_time: Number(payload.auth_time || payload.iat) || 0,
    };
  } catch {
    return null;
  }
}

function isRecentAuthTime(authTime, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!authTime || !Number.isFinite(Number(authTime))) {
    return false;
  }

  return nowSeconds - Number(authTime) <= config.reauthMaxAgeSeconds;
}

module.exports = {
  createSessionToken,
  verifySessionToken,
  isRecentAuthTime,
};

const crypto = require('crypto');
const prisma = require('../db');
const config = require('../utils/config');
const AppError = require('../utils/appError');

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRawToken() {
  return crypto.randomBytes(32).toString('hex');
}

async function invalidateActiveTokens(userId, type) {
  await prisma.emailToken.updateMany({
    where: {
      user_id: userId,
      type,
      used_at: null,
      expires_at: { gt: new Date() },
    },
    data: {
      used_at: new Date(),
    },
  });
}

async function createEmailToken(userId, type, ttlHours) {
  const rawToken = generateRawToken();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await invalidateActiveTokens(userId, type);

  await prisma.emailToken.create({
    data: {
      user_id: userId,
      type,
      token_hash: hashToken(rawToken),
      expires_at: expiresAt,
    },
  });

  return rawToken;
}

async function consumeEmailToken(rawToken, type) {
  const tokenHash = hashToken(rawToken);

  const record = await prisma.emailToken.findFirst({
    where: {
      token_hash: tokenHash,
      type,
    },
    include: { user: true },
  });

  if (!record) {
    throw new AppError('Invalid or expired token', 400);
  }

  if (record.used_at) {
    throw new AppError('Token has already been used', 400);
  }

  if (record.expires_at < new Date()) {
    throw new AppError('Invalid or expired token', 400);
  }

  await prisma.emailToken.update({
    where: { token_id: record.token_id },
    data: { used_at: new Date() },
  });

  return record.user;
}

module.exports = {
  createEmailToken,
  consumeEmailToken,
  invalidateActiveTokens,
};

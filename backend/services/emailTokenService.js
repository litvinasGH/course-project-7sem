const crypto = require('crypto');
const prisma = require('../db');
const AppError = require('../utils/appError');

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateRawToken() {
  return crypto.randomBytes(32).toString('hex');
}

function normalizeTypes(type) {
  const values = Array.isArray(type) ? type : [type];

  if (!values.length || values.some((value) => typeof value !== 'string' || !value.trim())) {
    throw new TypeError('Email token type is required');
  }

  return values;
}

async function invalidateActiveTokens(userId, type) {
  const types = normalizeTypes(type);

  await prisma.emailToken.updateMany({
    where: {
      user_id: userId,
      type: types.length === 1 ? types[0] : { in: types },
      used_at: null,
      expires_at: { gt: new Date() },
    },
    data: {
      used_at: new Date(),
    },
  });
}

async function createEmailToken(userId, type, ttlHours) {
  const [tokenType] = normalizeTypes(type);
  const rawToken = generateRawToken();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await invalidateActiveTokens(userId, tokenType);

  await prisma.emailToken.create({
    data: {
      user_id: userId,
      type: tokenType,
      token_hash: hashToken(rawToken),
      expires_at: expiresAt,
    },
  });

  return rawToken;
}

async function consumeEmailToken(rawToken, type) {
  const types = normalizeTypes(type);
  const tokenHash = hashToken(rawToken);

  const record = await prisma.emailToken.findFirst({
    where: {
      token_hash: tokenHash,
      type: types.length === 1 ? types[0] : { in: types },
      used_at: null,
      expires_at: { gt: new Date() },
    },
    include: { user: true },
  });

  if (!record) {
    const usedRecord = await prisma.emailToken.findFirst({
      where: {
        token_hash: tokenHash,
        type: types.length === 1 ? types[0] : { in: types },
        used_at: { not: null },
      },
      select: { token_id: true },
    });

    if (usedRecord) {
      throw new AppError('Token has already been used', 400);
    }

    throw new AppError('Invalid or expired token', 400);
  }

  const consumed = await prisma.emailToken.updateMany({
    where: {
      token_id: record.token_id,
      used_at: null,
      expires_at: { gt: new Date() },
    },
    data: {
      used_at: new Date(),
    },
  });

  if (consumed.count !== 1) {
    throw new AppError('Token has already been used', 400);
  }

  return record;
}

module.exports = {
  hashToken,
  generateRawToken,
  createEmailToken,
  consumeEmailToken,
  invalidateActiveTokens,
};

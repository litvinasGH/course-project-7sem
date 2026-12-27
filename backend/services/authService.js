const bcrypt = require('bcryptjs');
const prisma = require('../db');
const config = require('../utils/config');
const AppError = require('../utils/appError');
const { formatUser } = require('../utils/formatters');
const { buildContactUpdateData } = require('../utils/contacts');
const { createSessionToken } = require('../utils/session');
const { normalizeEmail } = require('../utils/validators');
const {
  createEmailToken,
  consumeEmailToken,
  invalidateActiveTokens,
} = require('./emailTokenService');
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendEmailChangeEmail,
} = require('./emailNotificationService');
const logger = require('../utils/logger');

const KNOWN_PROVIDERS = ['google', 'github'];

function isPasswordAccount(user) {
  return Boolean(user.password_hash);
}

function issueSessionToken(user) {
  return createSessionToken(user, Math.floor(Date.now() / 1000));
}

async function findUserByEmail(email) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return null;
  }

  return prisma.user.findFirst({
    where: {
      email: {
        equals: normalized,
        mode: 'insensitive',
      },
    },
  });
}

async function sendVerificationForUser(user) {
  const rawToken = await createEmailToken(
    user.user_id,
    'EMAIL_VERIFICATION',
    config.emailVerificationTtlHours,
  );

  await sendVerificationEmail(user, rawToken);
}

async function ensureEmailAvailable(email, excludeUserId) {
  const conflict = await prisma.user.findFirst({
    where: {
      ...(excludeUserId ? { user_id: { not: excludeUserId } } : {}),
      OR: [
        { email: { equals: email, mode: 'insensitive' } },
        { pending_email: { equals: email, mode: 'insensitive' } },
      ],
    },
  });

  if (conflict) {
    throw new AppError('Email is already registered', 409);
  }
}

async function issueEmailChangeToken(user, newEmail) {
  await invalidateActiveTokens(user.user_id, 'EMAIL_CHANGE');
  const rawToken = await createEmailToken(
    user.user_id,
    'EMAIL_CHANGE',
    config.emailChangeTtlHours,
  );
  await sendEmailChangeEmail({ ...user, pending_email: newEmail }, newEmail, rawToken);
}

async function registerUser(data) {
  await ensureEmailAvailable(data.email);
  const password_hash = await bcrypt.hash(data.password, 10);
  let user;

  try {
    user = await prisma.user.create({
      data: {
        name: data.name,
        email: normalizeEmail(data.email),
        password_hash,
        role: 'CANDIDATE',
        email_verified: false,
        onboarding_completed: false,
      },
    });
  } catch (err) {
    if (err.code === 'P2002') {
      logger.warn('register_failed', {
        reason: 'email_already_registered',
      });

      throw new AppError('Email is already registered', 409);
    }

    throw err;
  }

  await sendVerificationForUser(user);

  logger.action('register_success', {
    user_id: user.user_id,
    role: user.role,
  });

  return {
    user: formatUser(user),
    verification_required: true,
    message: 'Registration successful. Please verify your email.',
  };
}

async function loginUser(data) {
  const user = await findUserByEmail(data.email);

  if (!user) {
    logger.warn('login_failed', { reason: 'invalid_credentials' });
    throw new AppError('Invalid email or password', 401);
  }

  if (user.is_active === false) {
    logger.warn('login_failed', {
      user_id: user.user_id,
      reason: 'account_blocked',
    });

    throw new AppError('Account is blocked', 403);
  }

  if (!user.password_hash) {
    logger.warn('login_failed', {
      user_id: user.user_id,
      reason: 'oauth_only_account',
    });

    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await bcrypt.compare(data.password, user.password_hash);

  if (!isPasswordValid) {
    logger.warn('login_failed', {
      user_id: user.user_id,
      reason: 'invalid_password',
    });

    throw new AppError('Invalid email or password', 401);
  }

  if (!user.email_verified) {
    throw new AppError('Email address is not verified', 403);
  }

  logger.action('login_success', {
    user_id: user.user_id,
    role: user.role,
  });

  return {
    user: formatUser(user),
  };
}

async function verifyEmail(rawToken) {
  const record = await consumeEmailToken(rawToken, ['EMAIL_VERIFICATION', 'EMAIL_CHANGE']);
  const user = record.user;

  if (record.type === 'EMAIL_CHANGE') {
    if (!user.pending_email) {
      throw new AppError('Invalid or expired token', 400);
    }

    await ensureEmailAvailable(user.pending_email, user.user_id);

    let updatedUser;

    try {
      updatedUser = await prisma.user.update({
        where: { user_id: user.user_id },
        data: {
          email: user.pending_email,
          pending_email: null,
          email_verified: true,
        },
      });
    } catch (err) {
      if (err.code === 'P2002') {
        throw new AppError('Email is already registered', 409);
      }

      throw err;
    }

    await invalidateActiveTokens(user.user_id, 'EMAIL_CHANGE');

    logger.action('email_changed', { user_id: updatedUser.user_id });

    return {
      user: formatUser(updatedUser),
      message: 'Email address updated.',
    };
  }

  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: { email_verified: true },
  });

  await invalidateActiveTokens(user.user_id, 'EMAIL_VERIFICATION');

  logger.action('email_verified', { user_id: updatedUser.user_id });

  return {
    user: formatUser(updatedUser),
    message: 'Email address verified.',
  };
}

async function resendVerificationEmail(email) {
  const genericMessage = 'If the account exists, a verification email was sent.';
  const normalized = normalizeEmail(email);
  const user = normalized
    ? await prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: normalized, mode: 'insensitive' } },
            { pending_email: { equals: normalized, mode: 'insensitive' } },
          ],
        },
      })
    : null;

  if (!user) {
    return { message: genericMessage };
  }

  if (user.pending_email && normalizeEmail(user.pending_email) === normalized) {
    if (user.email_verified) {
      await issueEmailChangeToken(user, user.pending_email);
    }

    return { message: genericMessage };
  }

  if (user.email_verified || normalizeEmail(user.email) !== normalized) {
    return { message: genericMessage };
  }

  await sendVerificationForUser(user);

  return { message: genericMessage };
}

async function requestPasswordReset(email) {
  const genericMessage = 'If the account exists, a reset email was sent.';
  const user = await findUserByEmail(email);

  if (!user || !isPasswordAccount(user)) {
    return { message: genericMessage };
  }

  const rawToken = await createEmailToken(
    user.user_id,
    'PASSWORD_RESET',
    config.passwordResetTtlHours,
  );

  await sendPasswordResetEmail(user, rawToken);

  return { message: genericMessage };
}

async function resetPassword(rawToken, newPassword) {
  const record = await consumeEmailToken(rawToken, 'PASSWORD_RESET');
  const user = record.user;

  if (!isPasswordAccount(user)) {
    throw new AppError('Password reset is not available for this account', 400);
  }

  const password_hash = await bcrypt.hash(newPassword, 10);

  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: {
      password_hash,
      email_verified: true,
    },
  });

  await invalidateActiveTokens(user.user_id, 'PASSWORD_RESET');

  logger.action('password_reset_completed', { user_id: updatedUser.user_id });

  return { message: 'Password has been reset. You can sign in now.' };
}

function getCurrentUser(user) {
  return formatUser(user);
}

async function updateProfile(user, data) {
  if (data.role !== undefined && data.role !== null && data.role !== '') {
    throw new AppError('Role cannot be changed from profile settings', 403);
  }

  if (data.newPassword) {
    if (!user.password_hash) {
      throw new AppError('Password is not set', 400);
    }

    if (!data.currentPassword) {
      throw new AppError('Current password is required to set a new password', 400);
    }

    const isPasswordValid = await bcrypt.compare(data.currentPassword, user.password_hash);

    if (!isPasswordValid) {
      throw new AppError('Current password is incorrect', 400);
    }
  }

  const updateData = {
    name: data.name,
  };

  if (data.bio !== undefined) {
    updateData.bio = data.bio;
  }

  if (data.github_username !== undefined) {
    updateData.github_username = data.github_username;
  }

  Object.assign(updateData, buildContactUpdateData(data));

  if (data.newPassword) {
    updateData.password_hash = await bcrypt.hash(data.newPassword, 10);
  }

  const hasEmailField = data.email !== undefined;
  const requestedEmail = hasEmailField ? normalizeEmail(data.email) : null;
  const currentEmail = normalizeEmail(user.email);
  const pendingEmail = normalizeEmail(user.pending_email);
  const emailChanged = hasEmailField && Boolean(requestedEmail) && requestedEmail !== currentEmail;

  if (emailChanged) {
    await ensureEmailAvailable(requestedEmail, user.user_id);
    updateData.pending_email = requestedEmail;
  } else if (hasEmailField && pendingEmail) {
    updateData.pending_email = null;
  }

  let updatedUser;

  try {
    updatedUser = await prisma.user.update({
      where: { user_id: user.user_id },
      data: updateData,
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('Email is already registered', 409);
    }

    throw err;
  }

  if (emailChanged && requestedEmail !== pendingEmail) {
    await issueEmailChangeToken(updatedUser, requestedEmail);
  } else if (hasEmailField && !emailChanged && pendingEmail) {
    await invalidateActiveTokens(user.user_id, 'EMAIL_CHANGE');
  }

  logger.action('profile_updated', {
    user_id: updatedUser.user_id,
    password_changed: Boolean(data.newPassword),
    email_change_pending: emailChanged,
  });

  return formatUser(updatedUser);
}

async function completeOnboarding(user, data) {
  if (user.onboarding_completed) {
    throw new AppError('Onboarding is already completed', 400);
  }

  const requestedEmail = normalizeEmail(data.email);
  const currentEmail = normalizeEmail(user.email);
  const pendingEmail = normalizeEmail(user.pending_email);
  const emailChanged = Boolean(requestedEmail) && requestedEmail !== currentEmail;
  const updateData = {
    name: data.name,
    role: data.role,
    bio: data.bio,
    github_username: data.github_username,
    ...buildContactUpdateData(data),
    onboarding_completed: true,
  };

  if (emailChanged) {
    await ensureEmailAvailable(requestedEmail, user.user_id);
    updateData.pending_email = requestedEmail;
  } else if (pendingEmail) {
    updateData.pending_email = null;
  }

  let updatedUser;

  try {
    updatedUser = await prisma.user.update({
      where: { user_id: user.user_id },
      data: updateData,
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('Email is already registered', 409);
    }

    throw err;
  }

  if (emailChanged && requestedEmail !== pendingEmail) {
    await issueEmailChangeToken(updatedUser, requestedEmail);
  } else if (!emailChanged && pendingEmail) {
    await invalidateActiveTokens(user.user_id, 'EMAIL_CHANGE');
  }

  logger.action('onboarding_completed', {
    user_id: updatedUser.user_id,
    role: updatedUser.role,
  });

  return {
    user: formatUser(updatedUser),
  };
}

async function getSecurityState(user, reauthFresh) {
  const accounts = await prisma.oAuthAccount.findMany({
    where: { user_id: user.user_id },
    orderBy: { provider: 'asc' },
  });
  const byProvider = new Map(accounts.map((account) => [account.provider, account]));
  const usablePassword = Boolean(user.password_hash && user.email_verified);

  const providerList = KNOWN_PROVIDERS.map((provider) => {
    const account = byProvider.get(provider);
    const remainingOAuth = accounts.length - (account ? 1 : 0);
    const canUnlink = Boolean(account)
      && (remainingOAuth > 0 || usablePassword);

    return {
      provider,
      connected: Boolean(account),
      username: account?.provider_login || null,
      avatar_url: account?.avatar_url || null,
      connected_at: account?.created_at || null,
      can_unlink: canUnlink,
    };
  });

  return {
    email: user.email,
    email_verified: Boolean(user.email_verified),
    pending_email: user.pending_email || null,
    password_set: Boolean(user.password_hash),
    password_usable: usablePassword,
    can_remove_password: Boolean(user.password_hash) && accounts.length > 0,
    providers: providerList,
    reauth_fresh: Boolean(reauthFresh),
    reauth_max_age_seconds: config.reauthMaxAgeSeconds,
  };
}

async function getSecurityStateByUserId(userId, reauthFresh) {
  const user = await prisma.user.findUnique({
    where: { user_id: userId },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return getSecurityState(user, reauthFresh);
}

async function setPassword(user, password) {
  if (user.password_hash) {
    throw new AppError('Password is already set', 400);
  }

  const password_hash = await bcrypt.hash(password, 10);
  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: { password_hash },
  });

  logger.action('password_set', { user_id: user.user_id });

  return formatUser(updatedUser);
}

async function changePassword(user, currentPassword, newPassword) {
  if (!user.password_hash) {
    throw new AppError('Password is not set', 400);
  }

  const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);

  if (!isPasswordValid) {
    throw new AppError('Current password is incorrect', 400);
  }

  const password_hash = await bcrypt.hash(newPassword, 10);
  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: { password_hash },
  });

  logger.action('password_changed', { user_id: user.user_id });

  return formatUser(updatedUser);
}

async function removePassword(user) {
  if (!user.password_hash) {
    throw new AppError('Password is not set', 400);
  }

  const oauthCount = await prisma.oAuthAccount.count({
    where: { user_id: user.user_id },
  });

  if (oauthCount < 1) {
    throw new AppError('Cannot remove the last sign-in method', 400);
  }

  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: { password_hash: null },
  });

  logger.action('password_removed', { user_id: user.user_id });

  return formatUser(updatedUser);
}

async function unlinkOAuthProvider(user, provider) {
  const normalizedProvider = String(provider || '').trim().toLowerCase();

  if (!KNOWN_PROVIDERS.includes(normalizedProvider)) {
    throw new AppError('Unsupported sign-in provider', 400);
  }

  const account = await prisma.oAuthAccount.findUnique({
    where: {
      user_id_provider: {
        user_id: user.user_id,
        provider: normalizedProvider,
      },
    },
  });

  if (!account) {
    throw new AppError('Sign-in provider is not connected', 404);
  }

  const remainingOAuth = await prisma.oAuthAccount.count({
    where: {
      user_id: user.user_id,
      provider: { not: normalizedProvider },
    },
  });
  const usablePassword = Boolean(user.password_hash && user.email_verified);

  if (remainingOAuth === 0 && !usablePassword) {
    throw new AppError('Cannot remove the last sign-in method', 400);
  }

  await prisma.oAuthAccount.delete({
    where: { id: account.id },
  });

  logger.action('oauth_account_unlinked', {
    user_id: user.user_id,
    provider: normalizedProvider,
  });

  return getSecurityState(
    await prisma.user.findUnique({ where: { user_id: user.user_id } }),
    false,
  );
}

async function reauthenticateWithPassword(user, password) {
  if (!user.password_hash) {
    throw new AppError('Password sign-in is not configured for this account', 400);
  }

  const valid = await bcrypt.compare(password, user.password_hash);

  if (!valid) {
    throw new AppError('Current password is incorrect', 400);
  }

  logger.action('reauth_success', { user_id: user.user_id, method: 'password' });

  return formatUser(user);
}

module.exports = {
  registerUser,
  loginUser,
  verifyEmail,
  resendVerificationEmail,
  requestPasswordReset,
  resetPassword,
  getCurrentUser,
  updateProfile,
  completeOnboarding,
  getSecurityState,
  getSecurityStateByUserId,
  setPassword,
  changePassword,
  removePassword,
  unlinkOAuthProvider,
  reauthenticateWithPassword,
  issueSessionToken,
  isPasswordAccount,
};

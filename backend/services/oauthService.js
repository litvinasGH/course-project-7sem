const crypto = require('crypto');
const prisma = require('../db');
const config = require('../utils/config');
const {
  assertGitHubOAuthConfigured,
  assertGoogleOAuthConfigured,
} = require('../utils/config');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');
const { resolveSessionUser } = require('../middleware/authMiddleware');

const GITHUB_PROVIDER = 'github';
const GOOGLE_PROVIDER = 'google';
const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_USER_URL = 'https://api.github.com/user';
const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails';
const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const OAUTH_MODES = new Set(['login', 'link', 'reauth']);
const NEUTRAL_UNLINKED_MESSAGE = 'This sign-in method is not linked to an account. Sign in with your existing method and connect it in account settings.';

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function buildCodeChallenge(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

let googleKeyCache = {
  keys: new Map(),
  expiresAt: 0,
};

function clearGoogleKeyCache() {
  googleKeyCache = { keys: new Map(), expiresAt: 0 };
}

function decodeJwtSegment(segment) {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function parseCacheMaxAge(response) {
  const header = response.headers?.get?.('cache-control') || '';
  const match = String(header).match(/max-age=(\d+)/i);

  if (!match) {
    return 3600;
  }

  return Math.max(60, Number(match[1]) || 3600);
}

async function fetchGoogleKeys() {
  const response = await fetch(GOOGLE_JWKS_URL);

  if (!response.ok) {
    throw new Error(`Google JWKS request failed with status ${response.status}`);
  }

  const data = await response.json();
  const keys = new Map();

  if (!Array.isArray(data?.keys)) {
    throw new Error('Google JWKS response is invalid');
  }

  for (const jwk of data.keys) {
    if (jwk && jwk.kid && jwk.kty === 'RSA') {
      keys.set(String(jwk.kid), jwk);
    }
  }

  googleKeyCache = {
    keys,
    expiresAt: Date.now() + parseCacheMaxAge(response) * 1000,
  };

  return keys;
}

async function resolveGooglePublicKey(kid, forceRefresh = false) {
  if (!kid) {
    return null;
  }

  let keys = googleKeyCache.keys;

  if (forceRefresh || Date.now() >= googleKeyCache.expiresAt || !keys.has(kid)) {
    try {
      keys = await fetchGoogleKeys();
    } catch (err) {
      logger.warn('google_jwks_fetch_failed', { reason: err.message });
      return null;
    }
  }

  const jwk = keys.get(kid);

  if (!jwk) {
    return null;
  }

  try {
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
  } catch {
    return null;
  }
}

async function verifyGoogleIdToken(idToken, expectedNonce) {
  if (!idToken || typeof idToken !== 'string') {
    return null;
  }

  const parts = idToken.split('.');

  if (parts.length !== 3 || parts.some((part) => !part)) {
    return null;
  }

  const header = decodeJwtSegment(parts[0]);
  const payload = decodeJwtSegment(parts[1]);

  if (!header || header.alg !== 'RS256' || !header.kid || !payload || typeof payload !== 'object') {
    return null;
  }

  if (!expectedNonce || payload.nonce !== expectedNonce) {
    return null;
  }

  const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];

  if (!audience.includes(config.googleClientId)) {
    return null;
  }

  if (!['https://accounts.google.com', 'accounts.google.com'].includes(payload.iss)) {
    return null;
  }

  if (payload.azp && payload.azp !== config.googleClientId) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);

  if (!Number.isFinite(payload.exp) || payload.exp <= nowSeconds) {
    return null;
  }

  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    return null;
  }

  let publicKey = await resolveGooglePublicKey(String(header.kid));

  if (!publicKey) {
    return null;
  }

  let signatureValid = false;

  try {
    signatureValid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url'),
    );
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    // Retry once in case Google rotated signing keys.
    publicKey = await resolveGooglePublicKey(String(header.kid), true);

    if (!publicKey) {
      return null;
    }

    try {
      signatureValid = crypto.verify(
        'RSA-SHA256',
        Buffer.from(`${parts[0]}.${parts[1]}`),
        publicKey,
        Buffer.from(parts[2], 'base64url'),
      );
    } catch {
      signatureValid = false;
    }
  }

  return signatureValid ? payload : null;
}

async function createOAuthState({ provider, mode, user, sessionToken }) {
  if (!OAUTH_MODES.has(mode)) {
    throw new AppError('Invalid OAuth mode', 400);
  }

  if (mode !== 'login' && (!user?.user_id || !sessionToken)) {
    throw new AppError('Authentication is required', 401);
  }

  const rawState = randomToken(32);
  const nonce = provider === GOOGLE_PROVIDER ? randomToken(24) : null;
  const codeVerifier = provider === GOOGLE_PROVIDER ? randomToken(48) : null;
  const ttlSeconds = Math.max(60, config.oauthStateTtlSeconds);

  await prisma.oAuthState.create({
    data: {
      state_hash: hashValue(rawState),
      provider,
      mode,
      user_id: mode === 'login' ? null : user.user_id,
      session_hash: mode === 'login' ? null : hashValue(sessionToken),
      nonce,
      code_verifier: codeVerifier,
      expires_at: new Date(Date.now() + ttlSeconds * 1000),
    },
  });

  return { rawState, nonce, codeVerifier };
}

async function getGitHubAuthorizeUrl(context = {}) {
  assertGitHubOAuthConfigured();

  const mode = context.mode || 'login';
  const { rawState } = await createOAuthState({
    provider: GITHUB_PROVIDER,
    mode,
    user: context.user,
    sessionToken: context.sessionToken,
  });

  const params = new URLSearchParams({
    client_id: config.githubClientId,
    redirect_uri: config.githubCallbackUrl,
    scope: 'read:user user:email',
    state: rawState,
  });

  return `${GITHUB_AUTHORIZE_URL}?${params.toString()}`;
}

async function getGoogleAuthorizeUrl(context = {}) {
  assertGoogleOAuthConfigured();

  const mode = context.mode || 'login';
  const { rawState, nonce, codeVerifier } = await createOAuthState({
    provider: GOOGLE_PROVIDER,
    mode,
    user: context.user,
    sessionToken: context.sessionToken,
  });

  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleCallbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state: rawState,
    nonce,
    code_challenge: buildCodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    access_type: 'online',
    prompt: 'select_account',
  });

  return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
}

async function consumeOAuthState(rawState, expectedProvider) {
  if (!rawState || typeof rawState !== 'string') {
    throw new AppError('Invalid or expired OAuth state', 400);
  }

  const stateHash = hashValue(rawState);
  const record = await prisma.oAuthState.findUnique({
    where: { state_hash: stateHash },
  });
  const now = new Date();

  if (
    !record
    || record.provider !== expectedProvider
    || record.used_at
    || record.expires_at <= now
  ) {
    throw new AppError('Invalid or expired OAuth state', 400);
  }

  const consumed = await prisma.oAuthState.updateMany({
    where: {
      id: record.id,
      used_at: null,
      expires_at: { gt: now },
    },
    data: { used_at: now },
  });

  if (consumed.count !== 1) {
    throw new AppError('Invalid or expired OAuth state', 400);
  }

  return record;
}

async function verifyStateSession(record, sessionToken) {
  if (!record.user_id || !record.session_hash) {
    throw new AppError('Invalid OAuth session', 400);
  }

  if (!sessionToken || hashValue(sessionToken) !== record.session_hash) {
    throw new AppError('OAuth flow must be completed in the same session that started it', 400);
  }

  const resolved = await resolveSessionUser(sessionToken);

  if (!resolved || resolved.user.user_id !== record.user_id) {
    throw new AppError('Invalid OAuth session', 400);
  }

  return resolved.user;
}

function assertProviderLinked(user, profile) {
  return prisma.oAuthAccount.findUnique({
    where: {
      user_id_provider: {
        user_id: user.user_id,
        provider: profile.provider,
      },
    },
  }).then((account) => {
    if (!account || account.provider_account_id !== String(profile.providerId)) {
      throw new AppError('This provider account is not linked to your account', 403);
    }

    return account;
  });
}

async function exchangeGitHubCode(code) {
  const response = await fetch(GITHUB_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.githubClientId,
      client_secret: config.githubClientSecret,
      code,
      redirect_uri: config.githubCallbackUrl,
    }),
  });

  const data = await response.json();

  if (!response.ok || data.error) {
    logger.warn('github_token_exchange_failed', {
      error: data.error_description || data.error || response.status,
    });
    throw new AppError('GitHub authorization failed', 401);
  }

  if (!data.access_token) {
    throw new AppError('GitHub authorization failed', 401);
  }

  return data.access_token;
}

async function exchangeGoogleCode(code, codeVerifier, expectedNonce) {
  const body = new URLSearchParams({
    client_id: config.googleClientId,
    client_secret: config.googleClientSecret,
    code,
    redirect_uri: config.googleCallbackUrl,
    grant_type: 'authorization_code',
  });

  if (codeVerifier) {
    body.set('code_verifier', codeVerifier);
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const data = await response.json();

  if (!response.ok || data.error) {
    logger.warn('google_token_exchange_failed', {
      error: data.error_description || data.error || response.status,
    });
    throw new AppError('Google authorization failed', 401);
  }

  if (!data.access_token) {
    throw new AppError('Google authorization failed', 401);
  }

  const idTokenPayload = await verifyGoogleIdToken(data.id_token, expectedNonce);

  if (!idTokenPayload) {
    logger.warn('google_id_token_invalid');
    throw new AppError('Google authorization failed', 401);
  }

  return {
    accessToken: data.access_token,
    idTokenPayload,
  };
}

async function fetchGitHubJson(url, accessToken) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'candidate-selection-app',
    },
  });

  const data = await response.json();

  if (!response.ok) {
    logger.warn('github_api_request_failed', { status: response.status });
    throw new AppError('Failed to load GitHub profile', 502);
  }

  return data;
}

async function resolveGitHubPrimaryEmail(accessToken) {
  const emails = await fetchGitHubJson(GITHUB_EMAILS_URL, accessToken);
  const verified = Array.isArray(emails)
    ? emails.filter((entry) => entry.verified)
    : [];

  const primary = verified.find((entry) => entry.primary) || verified[0];

  return primary?.email ? normalizeEmail(primary.email) : null;
}

async function resolveGitHubProfile(accessToken) {
  const profile = await fetchGitHubJson(GITHUB_USER_URL, accessToken);
  const verifiedEmail = await resolveGitHubPrimaryEmail(accessToken);

  if (!verifiedEmail) {
    throw new AppError('GitHub account has no verified email', 400);
  }

  if (!profile.id) {
    throw new AppError('Failed to load GitHub profile', 502);
  }

  return {
    provider: GITHUB_PROVIDER,
    providerId: String(profile.id),
    name: String(profile.name || profile.login || '').trim(),
    email: verifiedEmail,
    avatar_url: profile.avatar_url || null,
    github_username: profile.login || null,
  };
}

async function resolveGoogleProfile(accessToken, idTokenPayload) {
  const response = await fetch(GOOGLE_USERINFO_URL, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const profile = await response.json();

  if (!response.ok) {
    logger.warn('google_api_request_failed', { status: response.status });
    throw new AppError('Failed to load Google profile', 502);
  }

  if (!profile.verified_email) {
    throw new AppError('Google account email is not verified', 400);
  }

  const email = normalizeEmail(profile.email);

  if (!email) {
    throw new AppError('Google account has no email address', 400);
  }

  if (idTokenPayload.email && normalizeEmail(idTokenPayload.email) !== email) {
    throw new AppError('Google authorization failed', 401);
  }

  if (idTokenPayload.email_verified === false) {
    throw new AppError('Google account email is not verified', 400);
  }

  const profileId = String(profile.id || profile.sub || '');

  if (idTokenPayload.sub && profileId && String(idTokenPayload.sub) !== profileId) {
    throw new AppError('Google authorization failed', 401);
  }

  const providerId = String(idTokenPayload.sub || profileId || '');

  if (!providerId) {
    throw new AppError('Failed to load Google profile', 502);
  }

  return {
    provider: GOOGLE_PROVIDER,
    providerId,
    name: String(profile.name || profile.given_name || email.split('@')[0] || '').trim(),
    email,
    avatar_url: profile.picture || null,
    github_username: null,
  };
}

async function findOAuthAccountWithUser(provider, providerId) {
  return prisma.oAuthAccount.findUnique({
    where: {
      provider_provider_account_id: {
        provider,
        provider_account_id: String(providerId),
      },
    },
    include: { user: true },
  });
}

async function updateExistingOAuthLogin(account, oauthProfile) {
  const accountUpdate = {};
  const userUpdate = {};

  if (oauthProfile.github_username && account.provider_login !== oauthProfile.github_username) {
    accountUpdate.provider_login = oauthProfile.github_username;
  }

  if (oauthProfile.avatar_url && account.avatar_url !== oauthProfile.avatar_url) {
    accountUpdate.avatar_url = oauthProfile.avatar_url;
  }

  if (!account.user.name && oauthProfile.name) {
    userUpdate.name = oauthProfile.name;
  }

  if (!account.user.avatar_url && oauthProfile.avatar_url) {
    userUpdate.avatar_url = oauthProfile.avatar_url;
  }

  if (!account.user.github_username && oauthProfile.github_username) {
    userUpdate.github_username = oauthProfile.github_username;
  }

  if (!Object.keys(accountUpdate).length && !Object.keys(userUpdate).length) {
    return account.user;
  }

  if (Object.keys(accountUpdate).length && Object.keys(userUpdate).length) {
    const [, user] = await prisma.$transaction([
      prisma.oAuthAccount.update({
        where: { id: account.id },
        data: accountUpdate,
      }),
      prisma.user.update({
        where: { user_id: account.user_id },
        data: userUpdate,
      }),
    ]);

    return user;
  }

  if (Object.keys(accountUpdate).length) {
    await prisma.oAuthAccount.update({
      where: { id: account.id },
      data: accountUpdate,
    });
    return account.user;
  }

  return prisma.user.update({
    where: { user_id: account.user_id },
    data: userUpdate,
  });
}

async function findOrCreateOAuthLoginUser(oauthProfile) {
  const existingAccount = await findOAuthAccountWithUser(
    oauthProfile.provider,
    oauthProfile.providerId,
  );

  if (existingAccount) {
    const user = await updateExistingOAuthLogin(existingAccount, oauthProfile);

    return {
      user,
      needsProfileSetup: !user.onboarding_completed,
    };
  }

  const existingEmailUser = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: oauthProfile.email, mode: 'insensitive' } },
        { pending_email: { equals: oauthProfile.email, mode: 'insensitive' } },
      ],
    },
    select: { user_id: true },
  });

  // Never link accounts automatically by matching email. The response is deliberately generic.
  if (existingEmailUser) {
    logger.warn('oauth_login_unlinked_provider', {
      provider: oauthProfile.provider,
    });
    throw new AppError(NEUTRAL_UNLINKED_MESSAGE, 409);
  }

  try {
    const user = await prisma.user.create({
      data: {
        name: oauthProfile.name,
        email: oauthProfile.email,
        password_hash: null,
        role: 'CANDIDATE',
        avatar_url: oauthProfile.avatar_url,
        github_username: oauthProfile.github_username,
        email_verified: true,
        onboarding_completed: false,
        oauthAccounts: {
          create: {
            provider: oauthProfile.provider,
            provider_account_id: String(oauthProfile.providerId),
            provider_login: oauthProfile.github_username,
            avatar_url: oauthProfile.avatar_url,
          },
        },
      },
    });

    logger.action('oauth_register_success', {
      user_id: user.user_id,
      provider: oauthProfile.provider,
    });

    return { user, needsProfileSetup: true };
  } catch (err) {
    if (err.code === 'P2002') {
      // A concurrent callback may have created the same provider account.
      const raced = await findOAuthAccountWithUser(
        oauthProfile.provider,
        oauthProfile.providerId,
      );

      if (raced) {
        const user = await updateExistingOAuthLogin(raced, oauthProfile);
        return { user, needsProfileSetup: !user.onboarding_completed };
      }

      throw new AppError(NEUTRAL_UNLINKED_MESSAGE, 409);
    }

    throw err;
  }
}

async function linkOAuthAccount(user, oauthProfile) {
  const provider = oauthProfile.provider;
  const providerAccountId = String(oauthProfile.providerId);

  const existingExternal = await prisma.oAuthAccount.findUnique({
    where: {
      provider_provider_account_id: {
        provider,
        provider_account_id: providerAccountId,
      },
    },
  });

  if (existingExternal) {
    if (existingExternal.user_id !== user.user_id) {
      throw new AppError('This provider account is already linked to another account', 409);
    }

    if (
      existingExternal.provider_login !== oauthProfile.github_username
      || existingExternal.avatar_url !== oauthProfile.avatar_url
    ) {
      await prisma.oAuthAccount.update({
        where: { id: existingExternal.id },
        data: {
          provider_login: oauthProfile.github_username || existingExternal.provider_login,
          avatar_url: oauthProfile.avatar_url || existingExternal.avatar_url,
        },
      });
    }

    return { user, alreadyLinked: true };
  }

  const existingForProvider = await prisma.oAuthAccount.findUnique({
    where: {
      user_id_provider: {
        user_id: user.user_id,
        provider,
      },
    },
  });

  if (existingForProvider) {
    if (existingForProvider.provider_account_id === providerAccountId) {
      return { user, alreadyLinked: true };
    }

    throw new AppError('Another account of this sign-in provider is already connected', 409);
  }

  try {
    await prisma.oAuthAccount.create({
      data: {
        user_id: user.user_id,
        provider,
        provider_account_id: providerAccountId,
        provider_login: oauthProfile.github_username,
        avatar_url: oauthProfile.avatar_url,
      },
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('This provider account is already linked to another account', 409);
    }

    throw err;
  }

  logger.action('oauth_account_linked', {
    user_id: user.user_id,
    provider,
  });

  return { user, alreadyLinked: false };
}

async function completeCallback(mode, stateRecord, oauthProfile, sessionUser) {
  if (mode === 'login') {
    const { user, needsProfileSetup } = await findOrCreateOAuthLoginUser(oauthProfile);

    if (user?.is_active === false) {
      logger.warn('oauth_login_blocked', {
        user_id: user.user_id,
        provider: oauthProfile.provider,
      });
      throw new AppError('Account is blocked', 403);
    }

    logger.action('oauth_login_success', {
      user_id: user.user_id,
      provider: oauthProfile.provider,
      needs_profile_setup: needsProfileSetup,
    });

    return {
      mode: 'login',
      user,
      needsProfileSetup,
    };
  }

  if (mode === 'link') {
    const { user, alreadyLinked } = await linkOAuthAccount(sessionUser, oauthProfile);

    return {
      mode: 'link',
      user,
      alreadyLinked,
      needsProfileSetup: !user.onboarding_completed,
    };
  }

  if (mode === 'reauth') {
    await assertProviderLinked(sessionUser, oauthProfile);

    logger.action('oauth_reauth_success', {
      user_id: sessionUser.user_id,
      provider: oauthProfile.provider,
    });

    return {
      mode: 'reauth',
      user: sessionUser,
      needsProfileSetup: !sessionUser.onboarding_completed,
    };
  }

  throw new AppError('Invalid OAuth mode', 400);
}

async function handleGitHubCallback(code, state, options = {}) {
  assertGitHubOAuthConfigured();

  if (!code) {
    throw new AppError('GitHub authorization code is missing', 400);
  }

  const stateRecord = await consumeOAuthState(state, GITHUB_PROVIDER);

  try {
    const sessionUser = stateRecord.mode === 'login'
      ? null
      : await verifyStateSession(stateRecord, options.sessionToken);

    const accessToken = await exchangeGitHubCode(code);
    const oauthProfile = await resolveGitHubProfile(accessToken);

    return await completeCallback(stateRecord.mode, stateRecord, oauthProfile, sessionUser);
  } catch (err) {
    if (err instanceof AppError) {
      err.oauthMode = stateRecord.mode;
    }

    throw err;
  }
}

async function handleGoogleCallback(code, state, options = {}) {
  assertGoogleOAuthConfigured();

  if (!code) {
    throw new AppError('Google authorization code is missing', 400);
  }

  const stateRecord = await consumeOAuthState(state, GOOGLE_PROVIDER);

  try {
    const sessionUser = stateRecord.mode === 'login'
      ? null
      : await verifyStateSession(stateRecord, options.sessionToken);

    const { accessToken, idTokenPayload } = await exchangeGoogleCode(
      code,
      stateRecord.code_verifier,
      stateRecord.nonce,
    );
    const oauthProfile = await resolveGoogleProfile(accessToken, idTokenPayload);

    return await completeCallback(stateRecord.mode, stateRecord, oauthProfile, sessionUser);
  } catch (err) {
    if (err instanceof AppError) {
      err.oauthMode = stateRecord.mode;
    }

    throw err;
  }
}

module.exports = {
  NEUTRAL_UNLINKED_MESSAGE,
  getGitHubAuthorizeUrl,
  getGoogleAuthorizeUrl,
  handleGitHubCallback,
  handleGoogleCallback,
  consumeOAuthState,
  linkOAuthAccount,
  verifyGoogleIdToken,
  clearGoogleKeyCache,
};

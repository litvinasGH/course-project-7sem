const crypto = require('crypto');
const prisma = require('../db');
const config = require('../utils/config');
const { assertGitHubOAuthConfigured, assertGoogleOAuthConfigured } = require('../utils/config');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');
const { createAuthResponse } = require('./authService');

const GITHUB_PROVIDER = 'github';
const GOOGLE_PROVIDER = 'google';
const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_USER_URL = 'https://api.github.com/user';
const GITHUB_EMAILS_URL = 'https://api.github.com/user/emails';
const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function signOAuthState(provider) {
  const body = Buffer.from(JSON.stringify({
    provider,
    ts: Date.now(),
    nonce: crypto.randomBytes(16).toString('hex'),
  })).toString('base64url');
  const signature = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(body)
    .digest('base64url');

  return `${body}.${signature}`;
}

function verifyOAuthState(state, expectedProvider) {
  if (!state || typeof state !== 'string') {
    throw new AppError('Invalid OAuth state', 400);
  }

  const [body, signature] = state.split('.');

  if (!body || !signature) {
    throw new AppError('Invalid OAuth state', 400);
  }

  const expected = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(body)
    .digest('base64url');

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    signatureBuffer.length !== expectedBuffer.length
    || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    throw new AppError('Invalid OAuth state', 400);
  }

  let payload;

  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new AppError('Invalid OAuth state', 400);
  }

  if (!payload?.ts || Date.now() - payload.ts > OAUTH_STATE_TTL_MS) {
    throw new AppError('OAuth state has expired', 400);
  }

  if (payload.provider !== expectedProvider) {
    throw new AppError('Invalid OAuth state', 400);
  }

  return payload;
}

function getGitHubAuthorizeUrl() {
  assertGitHubOAuthConfigured();

  const params = new URLSearchParams({
    client_id: config.githubClientId,
    redirect_uri: config.githubCallbackUrl,
    scope: 'read:user user:email',
    state: signOAuthState(GITHUB_PROVIDER),
  });

  return `${GITHUB_AUTHORIZE_URL}?${params.toString()}`;
}

function getGoogleAuthorizeUrl() {
  assertGoogleOAuthConfigured();

  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleCallbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state: signOAuthState(GOOGLE_PROVIDER),
    access_type: 'online',
    prompt: 'select_account',
  });

  return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`;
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

async function exchangeGoogleCode(code) {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      code,
      redirect_uri: config.googleCallbackUrl,
      grant_type: 'authorization_code',
    }),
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

  return data.access_token;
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
    logger.warn('github_api_request_failed', { url, status: response.status });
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
  const email = normalizeEmail(profile.email) || await resolveGitHubPrimaryEmail(accessToken);

  if (!email) {
    throw new AppError('GitHub account has no verified public email', 400);
  }

  return {
    provider: GITHUB_PROVIDER,
    providerId: String(profile.id),
    name: String(profile.name || profile.login || '').trim(),
    email,
    avatar_url: profile.avatar_url || null,
    github_username: profile.login || null,
  };
}

async function resolveGoogleProfile(accessToken) {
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

  return {
    provider: GOOGLE_PROVIDER,
    providerId: String(profile.id),
    name: String(profile.name || profile.given_name || email.split('@')[0] || '').trim(),
    email,
    avatar_url: profile.picture || null,
    github_username: null,
  };
}

async function findOrCreateOAuthUser(oauthProfile) {
  const { provider, providerId, email } = oauthProfile;

  const existingOAuthUser = await prisma.user.findFirst({
    where: {
      oauth_provider: provider,
      oauth_provider_id: providerId,
    },
  });

  if (existingOAuthUser) {
    const user = await prisma.user.update({
      where: { user_id: existingOAuthUser.user_id },
      data: {
        name: existingOAuthUser.name || oauthProfile.name,
        avatar_url: existingOAuthUser.avatar_url || oauthProfile.avatar_url,
        github_username: existingOAuthUser.github_username || oauthProfile.github_username,
        email_verified: true,
      },
    });

    return { user, needsProfileSetup: !user.onboarding_completed };
  }

  const existingEmailUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingEmailUser) {
    if (
      existingEmailUser.oauth_provider
      && (
        existingEmailUser.oauth_provider !== provider
        || existingEmailUser.oauth_provider_id !== providerId
      )
    ) {
      throw new AppError('Email is already linked to another sign-in method', 409);
    }

    const user = await prisma.user.update({
      where: { user_id: existingEmailUser.user_id },
      data: {
        oauth_provider: provider,
        oauth_provider_id: providerId,
        name: existingEmailUser.name || oauthProfile.name,
        avatar_url: existingEmailUser.avatar_url || oauthProfile.avatar_url,
        github_username: existingEmailUser.github_username || oauthProfile.github_username,
        email_verified: true,
      },
    });

    logger.action('oauth_account_linked', {
      user_id: user.user_id,
      provider,
      email: user.email,
    });

    return { user, needsProfileSetup: !user.onboarding_completed };
  }

  const user = await prisma.user.create({
    data: {
      name: oauthProfile.name,
      email,
      password_hash: null,
      oauth_provider: provider,
      oauth_provider_id: providerId,
      avatar_url: oauthProfile.avatar_url,
      github_username: oauthProfile.github_username,
      role: 'CANDIDATE',
      email_verified: true,
      onboarding_completed: false,
    },
  });

  logger.action('oauth_register_success', {
    user_id: user.user_id,
    provider,
    email: user.email,
  });

  return { user, needsProfileSetup: true };
}

async function handleGitHubCallback(code, state) {
  assertGitHubOAuthConfigured();

  if (!code) {
    throw new AppError('GitHub authorization code is missing', 400);
  }

  verifyOAuthState(state, GITHUB_PROVIDER);

  const accessToken = await exchangeGitHubCode(code);
  const oauthProfile = await resolveGitHubProfile(accessToken);
  const { user, needsProfileSetup } = await findOrCreateOAuthUser(oauthProfile);

  logger.action('github_login_success', {
    user_id: user.user_id,
    needs_profile_setup: needsProfileSetup,
  });

  return {
    ...createAuthResponse(user),
    needsProfileSetup,
  };
}

async function handleGoogleCallback(code, state) {
  assertGoogleOAuthConfigured();

  if (!code) {
    throw new AppError('Google authorization code is missing', 400);
  }

  verifyOAuthState(state, GOOGLE_PROVIDER);

  const accessToken = await exchangeGoogleCode(code);
  const oauthProfile = await resolveGoogleProfile(accessToken);
  const { user, needsProfileSetup } = await findOrCreateOAuthUser(oauthProfile);

  logger.action('google_login_success', {
    user_id: user.user_id,
    needs_profile_setup: needsProfileSetup,
  });

  return {
    ...createAuthResponse(user),
    needsProfileSetup,
  };
}

module.exports = {
  getGitHubAuthorizeUrl,
  getGoogleAuthorizeUrl,
  handleGitHubCallback,
  handleGoogleCallback,
};

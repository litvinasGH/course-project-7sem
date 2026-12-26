const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createResponderRecorder, findSetCookie } = require('./helpers');

const prisma = require('../db');
const config = require('../utils/config');
const AppError = require('../utils/appError');
const authService = require('../services/authService');
const oauthService = require('../services/oauthService');
const oauthController = require('../controllers/oauthController');
const { createSessionToken } = require('../utils/session');

const originalFetch = global.fetch;

function jsonResponse(data, { ok = true, status = 200, headers = {} } = {}) {
  return {
    ok,
    status,
    json: async () => data,
    headers: {
      get(name) {
        return headers[String(name).toLowerCase()] || null;
      },
    },
  };
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function futureDate(minutes = 10) {
  return new Date(Date.now() + minutes * 60 * 1000);
}

function activeStateRecord(overrides = {}) {
  return {
    id: 1,
    state_hash: 'irrelevant-for-mock',
    provider: 'github',
    mode: 'login',
    user_id: null,
    session_hash: null,
    nonce: null,
    code_verifier: null,
    expires_at: futureDate(),
    used_at: null,
    ...overrides,
  };
}

function installGitHubFetchMock({ profileEmail = 'unverified-public@example.test', verifiedEmails } = {}) {
  const emails = verifiedEmails || [
    { email: 'verified@example.test', primary: true, verified: true },
    { email: 'secondary@example.test', primary: false, verified: false },
  ];
  const calls = [];

  global.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });

    if (String(url).includes('/login/oauth/access_token')) {
      return jsonResponse({ access_token: 'gh-access-token-test' });
    }

    if (String(url) === 'https://api.github.com/user') {
      return jsonResponse({
        id: 12345,
        login: 'octo-test',
        name: 'Octo Test',
        email: profileEmail,
        avatar_url: 'https://avatars.example.test/octo.png',
      });
    }

    if (String(url) === 'https://api.github.com/user/emails') {
      return jsonResponse(emails);
    }

    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  return calls;
}

afterEach(() => {
  global.fetch = originalFetch;
});

test('OAuth state is random, hashed server-side, mode-aware, session-bound and expiring', async () => {
  let stored = null;
  prisma.oAuthState.create = async ({ data }) => {
    stored = data;
    return { id: 1, ...data };
  };
  const created = await oauthService.getGitHubAuthorizeUrl({
    mode: 'link',
    user: { user_id: 5 },
    sessionToken: 'session-token-abc',
  });
  const url = new URL(created);
  const rawState = url.searchParams.get('state');

  assert.ok(rawState && rawState.length >= 40);
  assert.equal(stored.provider, 'github');
  assert.equal(stored.mode, 'link');
  assert.equal(stored.user_id, 5);
  assert.equal(stored.session_hash, sha256('session-token-abc'));
  assert.equal(stored.state_hash, sha256(rawState));
  assert.notEqual(stored.state_hash, rawState);
  assert.ok(stored.expires_at > new Date());
  assert.equal(url.searchParams.get('client_id'), config.githubClientId);
  assert.equal(url.searchParams.get('redirect_uri'), config.githubCallbackUrl);
  assert.match(url.searchParams.get('scope'), /user:email/);

  await assert.rejects(
    () => oauthService.getGitHubAuthorizeUrl({ mode: 'link' }),
    (err) => err.statusCode === 401,
  );
  await assert.rejects(
    () => oauthService.getGitHubAuthorizeUrl({ mode: 'unknown' }),
    (err) => err.statusCode === 400,
  );

  let googleStored = null;
  prisma.oAuthState.create = async ({ data }) => {
    googleStored = data;
    return { id: 2, ...data };
  };
  const googleUrl = new URL(await oauthService.getGoogleAuthorizeUrl());
  const googleRawState = googleUrl.searchParams.get('state');
  assert.ok(googleStored.nonce);
  assert.equal(googleUrl.searchParams.get('nonce'), googleStored.nonce);
  assert.equal(googleStored.state_hash, sha256(googleRawState));
  assert.equal(
    googleUrl.searchParams.get('code_challenge'),
    crypto.createHash('sha256').update(googleStored.code_verifier).digest('base64url'),
  );
  assert.equal(googleUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(googleUrl.searchParams.get('response_type'), 'code');
});

test('OAuth state is one-time, expires, and must match provider', async () => {
  const rawState = 'raw-state-value';
  const hash = sha256(rawState);

  prisma.oAuthState.findUnique = async ({ where }) => {
    assert.equal(where.state_hash, hash);
    return activeStateRecord({ expires_at: new Date(Date.now() - 1000) });
  };
  await assert.rejects(
    () => oauthService.consumeOAuthState(rawState, 'github'),
    (err) => err.statusCode === 400,
  );

  prisma.oAuthState.findUnique = async () => activeStateRecord({ used_at: new Date() });
  await assert.rejects(
    () => oauthService.consumeOAuthState(rawState, 'github'),
    (err) => err.statusCode === 400,
  );

  prisma.oAuthState.findUnique = async () => activeStateRecord({ provider: 'google' });
  await assert.rejects(
    () => oauthService.consumeOAuthState(rawState, 'github'),
    (err) => err.statusCode === 400,
  );

  prisma.oAuthState.findUnique = async () => activeStateRecord();
  let updateWhere = null;
  prisma.oAuthState.updateMany = async ({ where }) => {
    updateWhere = where;
    return { count: 1 };
  };
  const consumed = await oauthService.consumeOAuthState(rawState, 'github');
  assert.equal(consumed.mode, 'login');
  assert.equal(updateWhere.used_at, null);

  prisma.oAuthState.updateMany = async () => ({ count: 0 });
  await assert.rejects(
    () => oauthService.consumeOAuthState(rawState, 'github'),
    (err) => err.statusCode === 400,
  );
});

test('GitHub OAuth does not auto-link by matching email and uses only verified email', async () => {
  const calls = installGitHubFetchMock();
  prisma.oAuthState.findUnique = async () => activeStateRecord({ mode: 'login' });
  prisma.oAuthState.updateMany = async () => ({ count: 1 });
  prisma.oAuthAccount.findUnique = async () => null;
  let conflictWhere = null;
  prisma.user.findFirst = async ({ where }) => {
    conflictWhere = where;
    return { user_id: 99 };
  };
  let userCreated = false;
  let accountCreated = false;
  prisma.user.create = async () => { userCreated = true; return { user_id: 100 }; };
  prisma.oAuthAccount.create = async () => { accountCreated = true; return {}; };

  await assert.rejects(
    () => oauthService.handleGitHubCallback('oauth-code', 'raw-state'),
    (err) => err.statusCode === 409 && err.message === oauthService.NEUTRAL_UNLINKED_MESSAGE,
  );

  assert.equal(userCreated, false);
  assert.equal(accountCreated, false);
  const emailLookup = JSON.stringify(conflictWhere);
  assert.match(emailLookup, /verified@example\.test/);
  assert.equal(emailLookup.includes('unverified-public@example.test'), false);
  const emailCall = calls.find((call) => call.url.endsWith('/user/emails'));
  assert.ok(emailCall, 'must fetch GitHub verified emails');
});

test('GitHub OAuth requires a verified email and rejects when none is verified', async () => {
  installGitHubFetchMock({ verifiedEmails: [{ email: 'unverified@example.test', primary: true, verified: false }] });
  prisma.oAuthState.findUnique = async () => activeStateRecord({ mode: 'login' });
  prisma.oAuthState.updateMany = async () => ({ count: 1 });

  await assert.rejects(
    () => oauthService.handleGitHubCallback('oauth-code', 'raw-state'),
    (err) => err.statusCode === 400 && /verified email/i.test(err.message),
  );
});

test('OAuth link callback binds to the session user and rejects other accounts', async () => {
  installGitHubFetchMock();
  const sessionUser = {
    user_id: 5,
    name: 'Existing User',
    email: 'existing@example.test',
    role: 'CANDIDATE',
    password_hash: null,
    onboarding_completed: true,
  };
  const sessionToken = createSessionToken(sessionUser);

  prisma.oAuthState.findUnique = async () => activeStateRecord({
    mode: 'link',
    user_id: 5,
    session_hash: sha256(sessionToken),
  });
  prisma.oAuthState.updateMany = async () => ({ count: 1 });
  prisma.user.findUnique = async () => sessionUser;
  let createdAccount = null;
  prisma.oAuthAccount.findUnique = async ({ where }) => {
    if (where.user_id_provider) {
      return null;
    }
    return null;
  };
  prisma.oAuthAccount.create = async ({ data }) => {
    createdAccount = data;
    return { id: 10, ...data };
  };

  const result = await oauthService.handleGitHubCallback('oauth-code', 'raw-state', { sessionToken });
  assert.equal(result.mode, 'link');
  assert.equal(result.alreadyLinked, false);
  assert.equal(result.user.user_id, 5);
  assert.equal(createdAccount.user_id, 5);
  assert.equal(createdAccount.provider, 'github');
  assert.equal(createdAccount.provider_account_id, '12345');

  // Repeating the same callback is idempotent.
  prisma.oAuthAccount.findUnique = async ({ where }) => {
    if (where.provider_provider_account_id) {
      return {
        id: 10,
        user_id: 5,
        provider: 'github',
        provider_account_id: '12345',
        provider_login: 'octo-test',
        avatar_url: 'https://avatars.example.test/octo.png',
        user: sessionUser,
      };
    }
    return null;
  };
  const repeat = await oauthService.handleGitHubCallback('oauth-code', 'raw-state', { sessionToken });
  assert.equal(repeat.alreadyLinked, true);

  // Calling the link callback in a different session is rejected.
  await assert.rejects(
    () => oauthService.handleGitHubCallback('oauth-code', 'raw-state', { sessionToken: 'other-session' }),
    (err) => err.statusCode === 400 && /same session/i.test(err.message),
  );

  // An external provider account already attached to a different local user is rejected.
  prisma.oAuthState.findUnique = async () => activeStateRecord({
    mode: 'link',
    user_id: 5,
    session_hash: sha256(sessionToken),
  });
  prisma.oAuthAccount.findUnique = async ({ where }) => {
    if (where.provider_provider_account_id) {
      return {
        id: 11,
        user_id: 99,
        provider: 'github',
        provider_account_id: '12345',
        provider_login: 'octo-test',
        avatar_url: 'https://avatars.example.test/octo.png',
      };
    }
    return null;
  };
  await assert.rejects(
    () => oauthService.handleGitHubCallback('oauth-code', 'raw-state', { sessionToken }),
    (err) => err.statusCode === 409,
  );

  // Same user cannot attach a second different external account for the same provider.
  prisma.oAuthAccount.findUnique = async ({ where }) => {
    if (where.user_id_provider) {
      return {
        id: 12,
        user_id: 5,
        provider: 'github',
        provider_account_id: 'different-id',
        provider_login: 'old-octo',
        avatar_url: null,
      };
    }
    return null;
  };
  await assert.rejects(
    () => oauthService.handleGitHubCallback('oauth-code', 'raw-state', { sessionToken }),
    (err) => err.statusCode === 409,
  );
});

test('Google ID token verification checks RSA signature, nonce, audience, issuer, azp and expiry', async () => {
  oauthService.clearGoogleKeyCache();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid', use: 'sig', alg: 'RS256' };
  let fetchCount = 0;

  global.fetch = async (url) => {
    assert.equal(String(url), 'https://www.googleapis.com/oauth2/v3/certs');
    fetchCount += 1;
    return jsonResponse({ keys: [jwk] }, { headers: { 'cache-control': 'public, max-age=3600' } });
  };

  function signToken(payload, { kid = 'test-kid' } = {}) {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey).toString('base64url');
    return `${header}.${body}.${signature}`;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const basePayload = {
    iss: 'https://accounts.google.com',
    aud: config.googleClientId,
    azp: config.googleClientId,
    sub: 'google-sub-123',
    email: 'google@example.test',
    email_verified: true,
    nonce: 'nonce-123',
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  };

  const valid = await oauthService.verifyGoogleIdToken(signToken(basePayload), 'nonce-123');
  assert.equal(valid.sub, 'google-sub-123');

  assert.equal(await oauthService.verifyGoogleIdToken(signToken(basePayload), 'wrong-nonce'), null);
  assert.equal(await oauthService.verifyGoogleIdToken(signToken({ ...basePayload, aud: 'other-client' }), 'nonce-123'), null);
  assert.equal(await oauthService.verifyGoogleIdToken(signToken({ ...basePayload, iss: 'https://evil.test' }), 'nonce-123'), null);
  assert.equal(await oauthService.verifyGoogleIdToken(signToken({ ...basePayload, azp: 'other-client' }), 'nonce-123'), null);
  assert.equal(await oauthService.verifyGoogleIdToken(signToken({ ...basePayload, exp: nowSeconds - 10 }), 'nonce-123'), null);

  const tampered = `${signToken(basePayload).slice(0, -2)}xx`;
  assert.equal(await oauthService.verifyGoogleIdToken(tampered, 'nonce-123'), null);
  assert.ok(fetchCount >= 1);
  oauthService.clearGoogleKeyCache();
});

test('OAuth callback sets HttpOnly cookie and never places JWT or provider secrets in redirect URL', async () => {
  installGitHubFetchMock();
  const rawState = 'callback-state-value';
  prisma.oAuthState.findUnique = async () => activeStateRecord({ mode: 'login' });
  prisma.oAuthState.updateMany = async () => ({ count: 1 });
  prisma.oAuthAccount.findUnique = async () => ({
    id: 21,
    user_id: 7,
    provider: 'github',
    provider_account_id: '12345',
    provider_login: 'octo-test',
    avatar_url: 'https://avatars.example.test/octo.png',
    user: {
      user_id: 7,
      name: 'Existing User',
      email: 'verified@example.test',
      role: 'CANDIDATE',
      avatar_url: 'https://avatars.example.test/octo.png',
      github_username: 'octo-test',
      password_hash: null,
      onboarding_completed: true,
    },
  });

  const req = {
    query: { code: 'provider-code-secret', state: rawState },
    headers: {
      cookie: `oauth_state_github=${encodeURIComponent(`login:${rawState}`)}`,
    },
  };
  const res = createResponderRecorder();

  await oauthController.githubCallback(req, res);

  assert.equal(res.statusCode, 302);
  assert.ok(res.redirectedTo.startsWith('https://app.example.test/oauth/callback?'));
  const redirectUrl = new URL(res.redirectedTo);
  assert.equal(redirectUrl.searchParams.get('provider'), 'github');
  assert.equal(redirectUrl.searchParams.get('setup'), '0');
  assert.equal(redirectUrl.searchParams.has('token'), false);
  assert.equal(res.redirectedTo.includes('provider-code-secret'), false);
  assert.equal(res.redirectedTo.includes(rawState), false);
  assert.equal(res.redirectedTo.includes('gh-access-token-test'), false);

  const setCookies = res.getHeader('Set-Cookie');
  const authCookie = findSetCookie(setCookies, 'auth_token');
  assert.ok(authCookie);
  assert.match(authCookie, /HttpOnly/i);
  assert.match(authCookie, /Secure/i);
  assert.match(authCookie, /SameSite=Lax/i);
  const clearedState = findSetCookie(setCookies, 'oauth_state_github');
  assert.ok(clearedState);
  assert.match(clearedState, /Max-Age=0/i);
});

test('OAuth callback rejects mismatched state binding without setting auth cookie', async () => {
  const res = createResponderRecorder();
  await oauthController.githubCallback({
    query: { code: 'provider-code-secret', state: 'state-from-attacker' },
    headers: { cookie: `oauth_state_github=${encodeURIComponent('login:other-state')}` },
  }, res);

  assert.equal(res.statusCode, 302);
  assert.match(res.redirectedTo, /\/oauth\/callback\?/);
  assert.match(res.redirectedTo, /error=Invalid\+or\+expired\+OAuth\+state/);
  const setCookies = res.getHeader('Set-Cookie') || [];
  assert.equal(findSetCookie(setCookies, 'auth_token'), null);
});

test('email change for OAuth-only account uses pending_email, one-time token and preserves current email until verified', async () => {
  const oauthOnlyUser = {
    user_id: 11,
    name: 'OAuth Only',
    email: 'old@example.test',
    pending_email: null,
    password_hash: null,
    role: 'CANDIDATE',
    email_verified: true,
    onboarding_completed: true,
    created_at: new Date(),
    updated_at: new Date(),
  };

  let conflictLookups = 0;
  prisma.user.findFirst = async () => {
    conflictLookups += 1;
    return null;
  };
  let updateData = null;
  prisma.user.update = async ({ data }) => {
    updateData = data;
    return { ...oauthOnlyUser, ...data };
  };
  let tokenTypeInvalidated = null;
  let createdTokenData = null;
  prisma.emailToken.updateMany = async ({ where }) => {
    tokenTypeInvalidated = where.type;
    return { count: 0 };
  };
  prisma.emailToken.create = async ({ data }) => {
    createdTokenData = data;
    return { token_id: 33, ...data };
  };

  const updated = await authService.updateProfile(oauthOnlyUser, {
    name: 'OAuth Only',
    email: 'New@Example.test',
  });

  assert.equal(conflictLookups, 1);
  assert.equal(updateData.email, undefined);
  assert.equal(updateData.pending_email, 'new@example.test');
  assert.equal(updated.email, 'old@example.test');
  assert.equal(updated.pending_email, 'new@example.test');
  assert.equal(updated.email_verified, true);
  assert.equal(tokenTypeInvalidated, 'EMAIL_CHANGE');
  assert.equal(createdTokenData.type, 'EMAIL_CHANGE');
  assert.match(createdTokenData.token_hash, /^[a-f0-9]{64}$/);
  assert.ok(createdTokenData.expires_at > new Date());
  const ttlMs = createdTokenData.expires_at.getTime() - Date.now();
  assert.ok(ttlMs <= 31 * 60 * 1000 && ttlMs > 25 * 60 * 1000);

  // Verifying the EMAIL_CHANGE token switches the active address and marks it verified.
  const rawToken = 'email-change-raw-token';
  const pendingUser = { ...oauthOnlyUser, pending_email: 'new@example.test' };
  let consumedWhere = null;
  prisma.emailToken.findFirst = async ({ where }) => {
    consumedWhere = where;
    return {
      token_id: 33,
      user_id: 11,
      type: 'EMAIL_CHANGE',
      token_hash: sha256(rawToken),
      expires_at: futureDate(),
      used_at: null,
      user: pendingUser,
    };
  };
  prisma.emailToken.updateMany = async ({ where }) => {
    if (where.token_id) {
      return { count: 1 };
    }
    return { count: 1 };
  };
  let verifiedUpdate = null;
  prisma.user.update = async ({ data }) => {
    verifiedUpdate = data;
    return { ...pendingUser, ...data };
  };
  prisma.user.findFirst = async () => null;

  const verified = await authService.verifyEmail(rawToken);
  assert.equal(verifiedUpdate.email, 'new@example.test');
  assert.equal(verifiedUpdate.pending_email, null);
  assert.equal(verifiedUpdate.email_verified, true);
  assert.equal(verified.user.email, 'new@example.test');
  assert.equal(verified.user.pending_email, null);
  assert.ok(consumedWhere.type);
  assert.deepEqual(consumedWhere.type, { in: ['EMAIL_VERIFICATION', 'EMAIL_CHANGE'] });

  // Reusing a consumed token is rejected.
  let findCalls = 0;
  prisma.emailToken.findFirst = async () => {
    findCalls += 1;
    if (findCalls === 1) {
      return null;
    }
    return { token_id: 33 };
  };
  await assert.rejects(
    () => authService.verifyEmail(rawToken),
    (err) => err.statusCode === 400 && /already been used/i.test(err.message),
  );
});

test('changing email back to current address cancels pending change and invalidates old tokens', async () => {
  const user = {
    user_id: 12,
    name: 'With Pending',
    email: 'current@example.test',
    pending_email: 'pending@example.test',
    password_hash: 'hash',
    role: 'CANDIDATE',
    email_verified: true,
    onboarding_completed: true,
  };
  prisma.user.findFirst = async () => null;
  let updateData = null;
  prisma.user.update = async ({ data }) => {
    updateData = data;
    return { ...user, ...data };
  };
  let invalidatedType = null;
  prisma.emailToken.updateMany = async ({ where }) => {
    invalidatedType = where.type;
    return { count: 1 };
  };
  prisma.emailToken.create = async () => {
    throw new Error('should not create a new email change token');
  };

  const updated = await authService.updateProfile(user, {
    name: 'With Pending',
    email: 'current@example.test',
  });
  assert.equal(updateData.pending_email, null);
  assert.equal(invalidatedType, 'EMAIL_CHANGE');
  assert.equal(updated.pending_email, null);
});

test('unrelated profile update preserves a pending email change and its token', async () => {
  const user = {
    user_id: 13,
    name: 'With Pending',
    email: 'current@example.test',
    pending_email: 'pending@example.test',
    password_hash: 'hash',
    role: 'CANDIDATE',
    email_verified: true,
    onboarding_completed: true,
  };
  let updateData = null;
  let invalidated = false;
  let created = false;
  prisma.user.update = async ({ data }) => {
    updateData = data;
    return { ...user, ...data };
  };
  prisma.emailToken.updateMany = async () => {
    invalidated = true;
    return { count: 1 };
  };
  prisma.emailToken.create = async () => {
    created = true;
    return {};
  };

  const updated = await authService.updateProfile(user, {
    name: 'Renamed only',
  });

  assert.equal(updateData.name, 'Renamed only');
  assert.equal(updateData.pending_email, undefined);
  assert.equal(invalidated, false);
  assert.equal(created, false);
  assert.equal(updated.pending_email, 'pending@example.test');
});

test('sign-in method safeguards: last method cannot be removed and password set does not verify email', async () => {
  const oauthAccount = {
    id: 1,
    user_id: 20,
    provider: 'google',
    provider_account_id: 'sub-20',
  };
  prisma.oAuthAccount.findUnique = async () => oauthAccount;
  prisma.oAuthAccount.findMany = async () => [];
  prisma.oAuthAccount.count = async () => 0;
  prisma.oAuthAccount.delete = async () => {
    throw new Error('should not delete');
  };

  const oauthOnlyUser = {
    user_id: 20,
    email: 'oauth@example.test',
    password_hash: null,
    email_verified: true,
  };
  await assert.rejects(
    () => authService.unlinkOAuthProvider(oauthOnlyUser, 'google'),
    (err) => err.statusCode === 400 && /last sign-in method/i.test(err.message),
  );

  const unverifiedPasswordUser = {
    ...oauthOnlyUser,
    password_hash: bcrypt.hashSync('password123', 4),
    email_verified: false,
  };
  await assert.rejects(
    () => authService.unlinkOAuthProvider(unverifiedPasswordUser, 'google'),
    (err) => err.statusCode === 400,
  );

  let deleted = false;
  prisma.oAuthAccount.delete = async () => { deleted = true; };
  prisma.oAuthAccount.count = async () => 1; // another provider remains
  prisma.user.findUnique = async () => ({
    ...oauthOnlyUser,
    password_hash: null,
  });
  const security = await authService.unlinkOAuthProvider(oauthOnlyUser, 'google');
  assert.equal(deleted, true);
  assert.equal(security.providers.find((item) => item.provider === 'google').connected, false);

  // Removing password requires at least one OAuth account.
  prisma.oAuthAccount.count = async () => 0;
  await assert.rejects(
    () => authService.removePassword(unverifiedPasswordUser),
    (err) => err.statusCode === 400 && /last sign-in method/i.test(err.message),
  );

  // Setting password only updates the bcrypt hash, never email_verified.
  const setUser = {
    user_id: 21,
    email: 'verify@example.test',
    password_hash: null,
    email_verified: false,
  };
  let passwordUpdate = null;
  prisma.user.update = async ({ data }) => {
    passwordUpdate = data;
    return { ...setUser, ...data };
  };
  const updated = await authService.setPassword(setUser, 'newpassword');
  assert.deepEqual(Object.keys(passwordUpdate), ['password_hash']);
  assert.equal(bcrypt.compareSync('newpassword', passwordUpdate.password_hash), true);
  assert.equal('email_verified' in passwordUpdate, false);
  assert.equal(updated.email, 'verify@example.test');
  assert.equal(updated.email_verified, false);
});

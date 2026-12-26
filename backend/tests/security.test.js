const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const {
  uploadsDir,
  makePng,
  findSetCookie,
  extractCookieHeadValue,
} = require('./helpers');

const app = require('../app');
const prisma = require('../db');
const config = require('../utils/config');
const { createSessionToken } = require('../utils/session');
const { csrfProtection, ensureCsrfCookie, issueCsrfCookie } = require('../middleware/csrfMiddleware');
const { createRateLimiter, resetRateLimits } = require('../middleware/rateLimitMiddleware');
const logger = require('../utils/logger');
const { createResponderRecorder } = require('./helpers');

const ORIGIN = 'http://localhost:5173';
const PASSWORD = 'password123';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);
const now = new Date('2026-12-26T12:00:00.000Z');

function makeUser(overrides = {}) {
  return {
    user_id: 7,
    name: 'Test Candidate',
    email: 'candidate@example.test',
    pending_email: null,
    password_hash: PASSWORD_HASH,
    role: 'CANDIDATE',
    avatar_url: null,
    bio: null,
    github_username: null,
    contact_phone: null,
    contact_telegram: null,
    contact_other: null,
    email_verified: true,
    onboarding_completed: true,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

let server;
let baseUrl;

before(async () => {
  const user = makeUser();
  prisma.user.findFirst = async ({ where }) => {
    const email = where?.email?.equals;
    if (typeof email === 'string' && email.toLowerCase() === user.email.toLowerCase()) {
      return user;
    }
    return null;
  };
  prisma.user.findUnique = async ({ where }) => {
    if (where?.user_id === user.user_id) {
      return user;
    }
    return null;
  };
  prisma.user.update = async ({ data }) => ({ ...user, ...data, updated_at: new Date() });
  prisma.oAuthAccount.findMany = async () => ([
    {
      id: 1,
      user_id: user.user_id,
      provider: 'google',
      provider_account_id: 'google-sub-1',
      provider_login: 'google-user',
      avatar_url: 'https://example.test/avatar.png',
      created_at: now,
      updated_at: now,
    },
  ]);

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  resetRateLimits();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

async function getCsrf() {
  const response = await fetch(`${baseUrl}/api/auth/csrf`);
  const setCookies = response.headers.getSetCookie();
  const cookie = findSetCookie(setCookies, 'csrf_token');
  assert.ok(cookie, 'csrf cookie should be issued');
  const { csrfToken } = await response.json();
  return { csrfToken, setCookies, cookieHeader: `csrf_token=${extractCookieHeadValue(setCookies, 'csrf_token')}` };
}

test('cookie + CSRF configuration is secure and host-header origins are not trusted', () => {
  assert.equal(app.get('trust proxy'), 1);
  assert.equal(config.cookieSecure, true);
  assert.equal(config.cookieSameSite, 'Lax');
  assert.equal(config.csrfCookieName, 'csrf_token');

  const res = createResponderRecorder();
  let error = null;
  const req = {
    method: 'POST',
    headers: {
      host: 'attacker.example',
      origin: 'https://attacker.example',
      cookie: 'csrf_token=abc123',
      'x-csrf-token': 'abc123',
    },
  };
  csrfProtection(req, res, (err) => { error = err; });
  assert.ok(error);
  assert.equal(error.statusCode, 403);

  error = null;
  csrfProtection({
    method: 'POST',
    headers: {
      origin: 'https://app.example.test',
      cookie: 'csrf_token=abc123',
      'x-csrf-token': 'abc123',
    },
  }, res, (err) => { error = err || null; });
  assert.equal(error, null);

  error = null;
  csrfProtection({
    method: 'POST',
    headers: {
      cookie: 'csrf_token=abc123',
      'x-csrf-token': 'abc123',
    },
  }, res, (err) => { error = err; });
  assert.ok(error);
  assert.equal(error.statusCode, 403);

  error = null;
  csrfProtection({
    method: 'POST',
    headers: {
      origin: 'https://app.example.test',
      cookie: 'csrf_token=abc123',
      'x-csrf-token': 'different',
    },
  }, res, (err) => { error = err; });
  assert.ok(error);
  assert.equal(error.statusCode, 403);

  const ensureRes = createResponderRecorder();
  let nextCalled = false;
  ensureCsrfCookie({ method: 'GET', headers: {} }, ensureRes, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.ok(ensureRes.getHeader('Set-Cookie'));
  assert.ok(ensureRes.getHeader('X-CSRF-Token'));

  const issueRes = createResponderRecorder();
  const issued = issueCsrfCookie(issueRes);
  assert.ok(issued);
  assert.equal(issueRes.getHeader('X-CSRF-Token'), issued);
});

test('login sets HttpOnly auth cookie, returns no JWT in body, and /me restores session', async () => {
  const { csrfToken, cookieHeader, setCookies } = await getCsrf();
  assert.ok(setCookies.every((entry) => !/auth_token=/.test(entry)));

  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'x-csrf-token': csrfToken,
      Origin: ORIGIN,
    },
    body: JSON.stringify({ email: 'Candidate@Example.Test', password: PASSWORD }),
  });
  const loginBody = await loginResponse.json();
  const loginCookies = loginResponse.headers.getSetCookie();
  const authCookie = findSetCookie(loginCookies, 'auth_token');
  const csrfCookie = findSetCookie(loginCookies, 'csrf_token');

  assert.equal(loginResponse.status, 200);
  assert.equal(loginBody.user.email, 'candidate@example.test');
  assert.equal('token' in loginBody, false);
  assert.equal(JSON.stringify(loginBody).includes('token'), false);
  assert.ok(authCookie, 'auth cookie should be set');
  assert.match(authCookie, /HttpOnly/i);
  assert.match(authCookie, /Secure/i);
  assert.match(authCookie, /SameSite=Lax/i);
  assert.ok(csrfCookie, 'fresh CSRF cookie should be issued on login');
  assert.doesNotMatch(csrfCookie, /HttpOnly/i);
  assert.match(csrfCookie, /Secure/i);

  const authToken = extractCookieHeadValue(loginCookies, 'auth_token');
  const csrfTokenAfterLogin = extractCookieHeadValue(loginCookies, 'csrf_token');

  const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `auth_token=${authToken}; csrf_token=${csrfTokenAfterLogin}` },
  });
  const meBody = await meResponse.json();
  assert.equal(meResponse.status, 200);
  assert.equal(meBody.user.email, 'candidate@example.test');
  assert.equal('token' in meBody, false);

  const securityResponse = await fetch(`${baseUrl}/api/auth/security`, {
    headers: { Cookie: `auth_token=${authToken}` },
  });
  const securityBody = await securityResponse.json();
  assert.equal(securityResponse.status, 200);
  assert.equal(securityBody.security.password_set, true);
  assert.equal(securityBody.security.providers.find((item) => item.provider === 'google').connected, true);
  assert.equal(securityBody.security.providers.find((item) => item.provider === 'github').connected, false);
  assert.equal(JSON.stringify(securityBody).includes('google-sub-1'), false);
  assert.equal(JSON.stringify(securityBody).includes('password_hash'), false);

  const logoutWithoutCsrf = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: `auth_token=${authToken}`,
      Origin: ORIGIN,
    },
  });
  assert.equal(logoutWithoutCsrf.status, 403);

  const logoutWithBadOrigin = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: `auth_token=${authToken}; csrf_token=${csrfTokenAfterLogin}`,
      'x-csrf-token': csrfTokenAfterLogin,
      Origin: 'https://evil.example',
    },
  });
  assert.equal(logoutWithBadOrigin.status, 403);

  const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: `auth_token=${authToken}; csrf_token=${csrfTokenAfterLogin}`,
      'x-csrf-token': csrfTokenAfterLogin,
      Origin: ORIGIN,
    },
  });
  const logoutCookies = logoutResponse.headers.getSetCookie();
  const clearedAuth = findSetCookie(logoutCookies, 'auth_token');
  assert.equal(logoutResponse.status, 200);
  assert.ok(clearedAuth);
  assert.match(clearedAuth, /Max-Age=0/i);
  assert.match(clearedAuth, /HttpOnly/i);
});

test('authenticated upload validates real bytes, derives extension and rejects spoofed files', async () => {
  const user = makeUser();
  const token = createSessionToken(user);
  const { csrfToken, cookieHeader } = await getCsrf();
  const authHeaders = {
    Cookie: `${cookieHeader}; auth_token=${token}`,
    'x-csrf-token': csrfToken,
    Origin: ORIGIN,
  };
  const avatarsDir = path.join(uploadsDir, 'avatars');
  const beforeFiles = fs.readdirSync(avatarsDir);

  const validForm = new FormData();
  validForm.append('image', new Blob([makePng()], { type: 'image/png' }), 'malicious.html');
  const validResponse = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
    method: 'POST',
    headers: authHeaders,
    body: validForm,
  });
  const validBody = await validResponse.json();
  assert.equal(validResponse.status, 200, JSON.stringify(validBody));
  assert.match(validBody.user.avatar_url, /^\/uploads\/avatars\/user-7-.*\.png$/);
  const afterValid = fs.readdirSync(avatarsDir).filter((name) => !beforeFiles.includes(name));
  assert.equal(afterValid.length, 1);
  assert.match(afterValid[0], /^user-7-.*\.png$/);

  const fakeForm = new FormData();
  fakeForm.append('image', new Blob(['plain text pretending to be png'], { type: 'image/png' }), 'photo.png');
  const fakeResponse = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
    method: 'POST',
    headers: authHeaders,
    body: fakeForm,
  });
  const fakeBody = await fakeResponse.json();
  assert.equal(fakeResponse.status, 400);
  assert.match(fakeBody.error, /Only JPG, PNG, and WebP images are allowed/);

  const wrongMimeForm = new FormData();
  wrongMimeForm.append('image', new Blob([makePng()], { type: 'image/gif' }), 'photo.png');
  const wrongMimeResponse = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
    method: 'POST',
    headers: authHeaders,
    body: wrongMimeForm,
  });
  assert.equal(wrongMimeResponse.status, 400);
  assert.match((await wrongMimeResponse.json()).error, /Only JPG, PNG, and WebP images are allowed/);

  const largeForm = new FormData();
  largeForm.append('image', new Blob([makePng(2000)], { type: 'image/png' }), 'large.png');
  const largeResponse = await fetch(`${baseUrl}/api/auth/profile/avatar`, {
    method: 'POST',
    headers: authHeaders,
    body: largeForm,
  });
  const largeBody = await largeResponse.json();
  assert.equal(largeResponse.status, 400);
  assert.match(largeBody.error, /too large/i);

  const savedAfterRejects = fs.readdirSync(avatarsDir);
  assert.deepEqual(savedAfterRejects, [...beforeFiles, ...afterValid]);
  assert.deepEqual(fs.readdirSync(path.join(uploadsDir, 'tmp')), []);
});

test('rate limiter enforces limits, normalizes email case and returns informative 429', async () => {
  let current = 1_000_000;
  const limiter = createRateLimiter({
    windowMs: 60_000,
    max: 2,
    keyGenerator: (req) => String(req.body?.email || '').toLowerCase(),
    now: () => current,
  });
  const req = { body: { email: 'Same@Example.Test' } };
  const results = [];
  const headers = {};

  for (let i = 0; i < 3; i += 1) {
    limiter(req, {
      setHeader(name, value) { headers[name] = value; },
    }, (err) => results.push(err || null));
  }

  assert.equal(results[0], null);
  assert.equal(results[1], null);
  assert.ok(results[2]);
  assert.equal(results[2].statusCode, 429);
  assert.equal(headers['Retry-After'], '60');

  current += 61_000;
  const afterWindow = [];
  limiter(req, { setHeader() {} }, (err) => afterWindow.push(err || null));
  assert.equal(afterWindow[0], null);

  resetRateLimits();

  const { csrfToken, cookieHeader } = await getCsrf();
  let lastResponse = null;
  let lastBody = null;

  for (let i = 0; i < 11; i += 1) {
    lastResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
        'x-csrf-token': csrfToken,
        Origin: ORIGIN,
      },
      body: JSON.stringify({
        email: i % 2 === 0 ? 'LIMIT@example.test' : 'limit@example.test',
        password: 'wrong-password',
      }),
    });
    lastBody = await lastResponse.json();
  }

  assert.equal(lastResponse.status, 429);
  assert.equal(typeof lastBody.error, 'string');
  assert.match(lastBody.error, /Too many requests/i);
  assert.ok(lastResponse.headers.get('retry-after'));
});

test('safe request logging context strips query parameters', () => {
  const context = logger.requestContext({
    method: 'GET',
    originalUrl: '/api/auth/verify-email?token=super-secret-token&state=secret-state',
    user: { user_id: 1, role: 'CANDIDATE' },
  });
  assert.equal(context.path, '/api/auth/verify-email');
  assert.equal(JSON.stringify(context).includes('super-secret-token'), false);
  assert.equal(JSON.stringify(context).includes('secret-state'), false);
});

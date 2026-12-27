const fs = require('fs');
const os = require('os');
const path = require('path');

const uploadsRoot = '/tmp/opencode';
fs.mkdirSync(uploadsRoot, { recursive: true });
const uploadsDir = fs.mkdtempSync(path.join(uploadsRoot, 'backend-tests-'));

process.env.NODE_ENV = 'test';
process.env.PORT = '0';
process.env.JWT_SECRET = 'test-only-secret-with-enough-entropy';
process.env.JWT_EXPIRES_IN = '1h';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/test_placeholder';
process.env.FRONTEND_URL = 'https://app.example.test';
process.env.COOKIE_SECURE = 'true';
process.env.COOKIE_SAME_SITE = 'Lax';
process.env.TRUST_PROXY_HOPS = '1';
process.env.REAUTH_MAX_AGE_SECONDS = '15m';
process.env.OAUTH_STATE_TTL_SECONDS = '10m';
process.env.UPLOADS_DIR = uploadsDir;
process.env.AVATAR_MAX_BYTES = '128';
process.env.COVER_MAX_BYTES = '5242880';
process.env.GITHUB_CLIENT_ID = 'test-github-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-github-client-secret';
process.env.GITHUB_CALLBACK_URL = 'https://app.example.test/api/auth/oauth/github/callback';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
process.env.GOOGLE_CALLBACK_URL = 'https://app.example.test/api/auth/oauth/google/callback';
process.env.SMTP_HOST = '';
process.env.EMAIL_CHANGE_TTL_MINUTES = '30';

process.on('exit', () => {
  try {
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }
});

// The generated Prisma client in a read-only checkout may predate new models.
// Tests stub delegates directly, so make sure the model containers exist.
try {
  const prisma = require('../db');
  for (const model of ['oAuthAccount', 'oAuthState', 'tag', 'applicationEvent', 'notification', 'adminActionLog']) {
    if (!prisma[model]) {
      prisma[model] = {};
    }
  }
} catch {
  // ignore if DB module cannot be loaded in a helper-only context
}

function crc32(buffer) {
  let crc = 0xffffffff;

  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];

    for (let j = 0; j < 8; j += 1) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function makePng(extraIdatBytes = 0) {
  const zlib = require('zlib');
  const crypto = require('crypto');
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.concat([
    Buffer.from([0, 10, 20, 30]),
    crypto.randomBytes(extraIdatBytes),
  ]);

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeJpeg() {
  const sof = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x01, 0x00, 0x01, 0x03,
    0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ]);
  const sos = Buffer.from([
    0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x00, 0x03, 0x00,
    0x00, 0x3f, 0x00,
  ]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    sof,
    sos,
    Buffer.from([0x00, 0xff, 0xd9]),
  ]);
}

function makeWebp() {
  const data = Buffer.alloc(10, 0);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + 8 + data.length, 4);
  header.write('WEBP', 8, 'ascii');
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.write('VP8 ', 0, 'ascii');
  chunkHeader.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, chunkHeader, data]);
}

function createResponderRecorder() {
  const headers = new Map();
  const res = {
    statusCode: 200,
    redirectedTo: null,
    body: null,
    headers,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.body = payload;
      return res;
    },
    send(payload) {
      res.body = payload;
      return res;
    },
    redirect(url) {
      res.statusCode = 302;
      res.redirectedTo = url;
      return res;
    },
  };
  return res;
}

function extractCookieHeadValue(setCookie, name) {
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  for (const entry of list) {
    if (String(entry).startsWith(`${name}=`)) {
      return String(entry).split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

function findSetCookie(setCookie, name) {
  const list = Array.isArray(setCookie) ? setCookie : [setCookie];
  return list.find((entry) => String(entry).startsWith(`${name}=`)) || null;
}

module.exports = {
  uploadsDir,
  crc32,
  makePng,
  makeJpeg,
  makeWebp,
  createResponderRecorder,
  extractCookieHeadValue,
  findSetCookie,
};

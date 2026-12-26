const fs = require('fs');
const path = require('path');
const config = require('./config');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIME_EXTENSION = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const EXTENSION_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

let crcTable = null;

function getCrcTable() {
  if (crcTable) {
    return crcTable;
  }

  crcTable = new Uint32Array(256);

  for (let n = 0; n < 256; n += 1) {
    let c = n;

    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }

    crcTable[n] = c >>> 0;
  }

  return crcTable;
}

function crc32(buffer) {
  const table = getCrcTable();
  let crc = 0xffffffff;

  for (let i = 0; i < buffer.length; i += 1) {
    crc = table[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function getUploadsRoot() {
  return config.uploadsDir;
}

function getAvatarDir() {
  return path.join(getUploadsRoot(), 'avatars');
}

function getCoverDir() {
  return path.join(getUploadsRoot(), 'covers');
}

function getTempDir() {
  return path.join(getUploadsRoot(), 'tmp');
}

function ensureUploadDirs() {
  fs.mkdirSync(getAvatarDir(), { recursive: true });
  fs.mkdirSync(getCoverDir(), { recursive: true });
  fs.mkdirSync(getTempDir(), { recursive: true });
}

function extensionForMime(mimetype) {
  return MIME_EXTENSION[mimetype] || '';
}

function isAllowedImage(mimetype) {
  return ALLOWED_MIME_TYPES.has(mimetype);
}

function isValidPng(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(signature)) {
    return false;
  }

  let offset = 8;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;
  let chunkIndex = 0;

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = offset + 8;
    const crcStart = dataStart + length;

    if (length > buffer.length || crcStart + 4 > buffer.length) {
      return false;
    }

    const typeBuffer = buffer.subarray(typeStart, typeStart + 4);
    const type = typeBuffer.toString('ascii');

    if (chunkIndex === 0 && (type !== 'IHDR' || length !== 13)) {
      return false;
    }

    const expectedCrc = buffer.readUInt32BE(crcStart);
    const actualCrc = crc32(buffer.subarray(typeStart, crcStart));

    if (expectedCrc !== actualCrc) {
      return false;
    }

    if (type === 'IHDR') {
      if (sawIhdr) {
        return false;
      }

      const width = buffer.readUInt32BE(dataStart);
      const height = buffer.readUInt32BE(dataStart + 4);

      if (width === 0 || height === 0) {
        return false;
      }

      sawIhdr = true;
    } else if (type === 'IDAT') {
      sawIdat = true;
    } else if (type === 'IEND') {
      sawIend = true;
      offset = crcStart + 4;
      break;
    }

    offset = crcStart + 4;
    chunkIndex += 1;
  }

  return sawIhdr && sawIdat && sawIend && offset === buffer.length;
}

function isValidJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return false;
  }

  let offset = 2;
  let sawSof = false;
  let sawSos = false;
  let sawEoi = false;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      if (!sawSos) {
        return false;
      }

      offset += 1;
      continue;
    }

    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset += 1;
    }

    if (offset >= buffer.length) {
      break;
    }

    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd9) {
      sawEoi = true;
      break;
    }

    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > buffer.length) {
      return false;
    }

    const segmentLength = buffer.readUInt16BE(offset);

    if (segmentLength < 2 || offset + segmentLength > buffer.length) {
      return false;
    }

    const isSof = (
      (marker >= 0xc0 && marker <= 0xc3)
      || (marker >= 0xc5 && marker <= 0xc7)
      || (marker >= 0xc9 && marker <= 0xcb)
      || (marker >= 0xcd && marker <= 0xcf)
    );

    if (isSof) {
      if (segmentLength < 7) {
        return false;
      }

      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);

      if (width === 0 || height === 0) {
        return false;
      }

      sawSof = true;
    }

    if (marker === 0xda) {
      sawSos = true;
      offset += segmentLength;
      continue;
    }

    offset += segmentLength;
  }

  return sawSof && sawSos && sawEoi;
}

function isValidWebp(buffer) {
  if (buffer.length < 20) {
    return false;
  }

  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    return false;
  }

  const riffSize = buffer.readUInt32LE(4);

  if (riffSize + 8 !== buffer.length) {
    return false;
  }

  let offset = 12;
  let sawChunk = false;

  while (offset + 8 <= buffer.length) {
    const chunkType = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const paddedSize = chunkSize + (chunkSize % 2);

    if (dataStart + paddedSize > buffer.length) {
      return false;
    }

    if (!sawChunk && !['VP8 ', 'VP8L', 'VP8X'].includes(chunkType)) {
      return false;
    }

    if (!sawChunk && chunkType === 'VP8X' && chunkSize < 10) {
      return false;
    }

    sawChunk = true;
    offset = dataStart + paddedSize;
  }

  return sawChunk && offset === buffer.length;
}

function detectImageTypeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return null;
  }

  if (isValidPng(buffer)) {
    return { mime: 'image/png', extension: '.png' };
  }

  if (isValidJpeg(buffer)) {
    return { mime: 'image/jpeg', extension: '.jpg' };
  }

  if (isValidWebp(buffer)) {
    return { mime: 'image/webp', extension: '.webp' };
  }

  return null;
}

function detectImageType(filePath) {
  try {
    const stats = fs.statSync(filePath);

    if (!stats.isFile() || stats.size === 0) {
      return null;
    }

    const buffer = fs.readFileSync(filePath);
    return detectImageTypeFromBuffer(buffer);
  } catch {
    return null;
  }
}

function toPublicUrl(relativePath) {
  if (!relativePath) {
    return null;
  }

  return relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
}

function toRelativePublicUrl(subdir, filename) {
  return `/uploads/${subdir}/${filename}`;
}

function resolveStoredPath(publicUrl) {
  if (!publicUrl) {
    return null;
  }

  const normalized = String(publicUrl).replace(/^\/+/, '');
  const prefix = 'uploads/';

  if (!normalized.startsWith(prefix)) {
    return null;
  }

  const resolved = path.resolve(getUploadsRoot(), normalized.slice(prefix.length));
  const root = path.resolve(getUploadsRoot());

  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    return null;
  }

  return resolved;
}

function deleteStoredFile(publicUrl) {
  const absolutePath = resolveStoredPath(publicUrl);

  if (!absolutePath) {
    return;
  }

  try {
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  } catch {
    // ignore cleanup errors
  }
}

function safeUnlink(filePath) {
  if (!filePath) {
    return;
  }

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors
  }
}

module.exports = {
  ALLOWED_MIME_TYPES,
  MIME_EXTENSION,
  EXTENSION_MIME,
  getUploadsRoot,
  getAvatarDir,
  getCoverDir,
  getTempDir,
  ensureUploadDirs,
  extensionForMime,
  isAllowedImage,
  detectImageTypeFromBuffer,
  detectImageType,
  isValidPng,
  isValidJpeg,
  isValidWebp,
  toPublicUrl,
  toRelativePublicUrl,
  resolveStoredPath,
  deleteStoredFile,
  safeUnlink,
};

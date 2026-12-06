const fs = require('fs');
const path = require('path');
const config = require('./config');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIME_EXTENSION = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function getUploadsRoot() {
  return config.uploadsDir;
}

function getAvatarDir() {
  return path.join(getUploadsRoot(), 'avatars');
}

function getCoverDir() {
  return path.join(getUploadsRoot(), 'covers');
}

function ensureUploadDirs() {
  fs.mkdirSync(getAvatarDir(), { recursive: true });
  fs.mkdirSync(getCoverDir(), { recursive: true });
}

function extensionForMime(mimetype) {
  return MIME_EXTENSION[mimetype] || '';
}

function isAllowedImage(mimetype) {
  return ALLOWED_MIME_TYPES.has(mimetype);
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

  const normalized = publicUrl.replace(/^\/+/, '');
  const prefix = 'uploads/';

  if (!normalized.startsWith(prefix)) {
    return null;
  }

  return path.join(getUploadsRoot(), normalized.slice(prefix.length));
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

module.exports = {
  ALLOWED_MIME_TYPES,
  getUploadsRoot,
  getAvatarDir,
  getCoverDir,
  ensureUploadDirs,
  extensionForMime,
  isAllowedImage,
  toPublicUrl,
  toRelativePublicUrl,
  resolveStoredPath,
  deleteStoredFile,
};

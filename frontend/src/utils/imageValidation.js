const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validateImageFile(file, maxBytes, t) {
  if (!file) {
    return '';
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return t('upload.invalidType');
  }

  if (file.size > maxBytes) {
    return t('upload.tooLarge', { max: Math.round(maxBytes / (1024 * 1024)) });
  }

  return '';
}

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

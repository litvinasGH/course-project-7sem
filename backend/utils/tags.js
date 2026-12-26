const MAX_TAG_DISPLAY_LENGTH = 60;
const MAX_TAG_SLUG_LENGTH = 40;
const MAX_TAG_INPUT_LENGTH = 120;

function normalizeTagDisplayName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeTagSlug(value) {
  const display = normalizeTagDisplayName(value);

  if (!display) {
    return '';
  }

  const slug = display
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-]+|[-]+$/g, '');

  if (!slug || slug.length > MAX_TAG_SLUG_LENGTH) {
    return '';
  }

  if (!/[\p{L}\p{N}+#.]/u.test(slug)) {
    return '';
  }

  return slug;
}

function parseRawTagEntries(value) {
  if (value === undefined || value === null) {
    return [];
  }

  const raw = Array.isArray(value) ? value : String(value).split(',');

  return raw.flatMap((entry) => {
    if (entry === undefined || entry === null) {
      return [];
    }

    if (Array.isArray(entry)) {
      return parseRawTagEntries(entry);
    }

    return [String(entry)];
  });
}

function collectTagInput(value) {
  const entries = parseRawTagEntries(value);
  const tags = [];
  const errors = [];
  const seen = new Set();

  for (const rawEntry of entries) {
    const raw = String(rawEntry ?? '').trim();

    if (!raw) {
      continue;
    }

    const displayName = normalizeTagDisplayName(raw);
    const slug = normalizeTagSlug(raw);

    if (
      raw.length > MAX_TAG_INPUT_LENGTH
      || displayName.length > MAX_TAG_DISPLAY_LENGTH
      || !slug
    ) {
      errors.push(`tag "${raw.slice(0, 40)}" is invalid`);
      continue;
    }

    if (seen.has(slug)) {
      continue;
    }

    seen.add(slug);
    tags.push({ slug, displayName });
  }

  return { tags, errors };
}

function parseTagList(value) {
  return collectTagInput(value).tags.map((tag) => tag.slug);
}

module.exports = {
  MAX_TAG_DISPLAY_LENGTH,
  MAX_TAG_SLUG_LENGTH,
  MAX_TAG_INPUT_LENGTH,
  normalizeTagDisplayName,
  normalizeTagSlug,
  collectTagInput,
  parseTagList,
};

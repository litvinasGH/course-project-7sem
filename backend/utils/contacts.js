const MAX_CONTACT_LENGTH = 120;

function normalizeOptionalContact(value) {
  if (value === undefined || value === null) {
    return undefined;
  }

  const trimmed = String(value).trim();

  if (!trimmed) {
    return null;
  }

  if (trimmed.length > MAX_CONTACT_LENGTH) {
    return undefined;
  }

  return trimmed;
}

function hasAtLeastOneContact(user) {
  if (!user) {
    return false;
  }

  return Boolean(
    String(user.email || '').trim()
    || String(user.contact_phone || '').trim()
    || String(user.contact_telegram || '').trim()
    || String(user.contact_other || '').trim(),
  );
}

function extractContactFields(body) {
  const phone = normalizeOptionalContact(body.contact_phone ?? body.contactPhone);
  const telegram = normalizeOptionalContact(body.contact_telegram ?? body.contactTelegram);
  const other = normalizeOptionalContact(body.contact_other ?? body.contactOther);

  return { phone, telegram, other };
}

function buildContactUpdateData(body) {
  const { phone, telegram, other } = extractContactFields(body);
  const data = {};

  if (phone !== undefined) {
    data.contact_phone = phone;
  }

  if (telegram !== undefined) {
    data.contact_telegram = telegram;
  }

  if (other !== undefined) {
    data.contact_other = other;
  }

  return data;
}

function formatUserContacts(user) {
  return {
    email: user.email || null,
    phone: user.contact_phone || null,
    telegram: user.contact_telegram || null,
    other: user.contact_other || null,
  };
}

function formatPublicContactSummary(user) {
  const items = [];

  if (user.contact_telegram) {
    items.push({ type: 'telegram', value: user.contact_telegram });
  }

  if (user.contact_phone) {
    items.push({ type: 'phone', value: user.contact_phone });
  }

  if (user.contact_other) {
    items.push({ type: 'other', value: user.contact_other });
  }

  return items;
}

module.exports = {
  MAX_CONTACT_LENGTH,
  normalizeOptionalContact,
  hasAtLeastOneContact,
  extractContactFields,
  buildContactUpdateData,
  formatUserContacts,
  formatPublicContactSummary,
};

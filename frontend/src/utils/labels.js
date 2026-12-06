export function roleLabel(role, t) {
  const key = `roles.${role}`;
  const value = t(key);

  return value === key ? t('roles.unknown') : value;
}

export function statusLabel(status, t) {
  if (!status) {
    return '';
  }

  const key = `status.${status}`;
  const translated = t(key);

  return translated === key ? status : translated;
}

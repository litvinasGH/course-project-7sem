export function githubProfileUrl(username) {
  const value = String(username || '').trim();

  if (!value) {
    return null;
  }

  return `https://github.com/${value.replace(/^@/, '')}`;
}

export function normalizeGithubInput(value) {
  const trimmed = String(value || '').trim();

  if (!trimmed) {
    return '';
  }

  const urlMatch = trimmed.match(/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/i);

  if (urlMatch) {
    return urlMatch[1];
  }

  return trimmed.replace(/^@/, '');
}

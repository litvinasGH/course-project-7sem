const TAG_LABELS = {
  csharp: 'C#',
  'c-sharp': 'C#',
  react: 'React',
  nodejs: 'Node.js',
  qa: 'QA',
  devops: 'DevOps',
  python: 'Python',
  java: 'Java',
  typescript: 'TypeScript',
  go: 'Go',
  dotnet: '.NET',
};

export function formatTagLabel(name) {
  const key = String(name || '').trim().toLowerCase();

  if (TAG_LABELS[key]) {
    return TAG_LABELS[key];
  }

  return key
    .split(/[-_]/g)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

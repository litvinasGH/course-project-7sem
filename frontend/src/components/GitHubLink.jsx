import { githubProfileUrl } from '../utils/github';
import { useTranslation } from '../hooks/useTranslation';

export default function GitHubLink({ username, className = '' }) {
  const { t } = useTranslation();
  const url = githubProfileUrl(username);

  if (!url) {
    return null;
  }

  return (
    <a
      className={`github-link ${className}`.trim()}
      href={url}
      target="_blank"
      rel="noreferrer"
    >
      {t('profile.githubView', { username })}
    </a>
  );
}

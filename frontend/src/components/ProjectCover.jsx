import { useTranslation } from '../hooks/useTranslation';
import { mediaUrl } from '../utils/media';

export default function ProjectCover({
  project,
  className = '',
  compact = false,
}) {
  const { t } = useTranslation();
  const src = mediaUrl(project?.cover_image_url);
  const label = project?.name || t('media.projectCover');

  return (
    <div
      className={`project-cover ${compact ? 'project-cover--compact' : ''} ${className}`.trim()}
      role="img"
      aria-label={label}
    >
      {src ? (
        <img className="project-cover-image" src={src} alt="" loading="lazy" />
      ) : (
        <div className="project-cover-placeholder">
          <span className="project-cover-placeholder-icon" aria-hidden="true">◫</span>
          <span className="project-cover-placeholder-text">{t('media.projectCoverPlaceholder')}</span>
        </div>
      )}
    </div>
  );
}

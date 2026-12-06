import { mediaUrl, initialsFromName } from '../utils/media';

const SIZES = {
  sm: 28,
  md: 36,
  lg: 48,
  xl: 64,
};

export default function Avatar({
  user,
  name,
  size = 'md',
  className = '',
}) {
  const displayName = name || user?.name || '';
  const src = mediaUrl(user?.avatar_url);
  const pixels = SIZES[size] || SIZES.md;
  const initials = initialsFromName(displayName);

  return (
    <span
      className={`avatar avatar--${size} ${className}`.trim()}
      style={{ '--avatar-size': `${pixels}px` }}
      title={displayName || undefined}
      aria-hidden={!displayName}
    >
      {src ? (
        <img className="avatar-image" src={src} alt={displayName || ''} loading="lazy" />
      ) : (
        <span className="avatar-placeholder" aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}

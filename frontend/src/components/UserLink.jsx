import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';

export default function UserLink({
  user,
  name,
  showAvatar = true,
  avatarSize = 'md',
  className = '',
}) {
  if (!user?.user_id) {
    return <span className={className}>{name || ''}</span>;
  }

  const displayName = name || user.name || '';

  return (
    <Link className={`user-link ${className}`.trim()} to={`/users/${user.user_id}`}>
      {showAvatar ? <Avatar user={user} name={displayName} size={avatarSize} /> : null}
      <span className="user-link-name">{displayName}</span>
    </Link>
  );
}

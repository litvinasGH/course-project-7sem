import UserLink from './UserLink.jsx';
import GitHubLink from './GitHubLink.jsx';
import { useTranslation } from '../hooks/useTranslation';

const OWNER_PM_ROLE = 'Project Manager';

export default function ProjectMemberCard({
  member,
  canRemove = false,
  onRemove,
  removing = false,
}) {
  const { t } = useTranslation();
  const user = member.user;
  const rating = member.rating;
  const isOwnerPm = member.role_in_project === OWNER_PM_ROLE;

  return (
    <article className="member-card">
      <UserLink user={user} name={user?.name} avatarSize="md" className="member-card-link" />
      <p className="member-role">{member.role_in_project}</p>
      {user?.github_username ? (
        <p className="muted">
          <GitHubLink username={user.github_username} />
        </p>
      ) : null}
      {rating?.value !== null && rating?.value !== undefined ? (
        <p className="muted">
          {t('projects.details.memberRating', {
            score: rating.value,
            max: rating.scale_max || 10,
            count: rating.sample_size || 0,
          })}
        </p>
      ) : (
        <p className="muted">{t('projects.details.memberRatingUnavailable')}</p>
      )}
      {canRemove && !isOwnerPm && onRemove ? (
        <div className="member-card-actions">
          <button
            className="button danger"
            type="button"
            onClick={() => onRemove(member)}
            disabled={removing}
          >
            {removing ? t('common.removing') : t('projects.details.removeMember')}
          </button>
        </div>
      ) : null}
    </article>
  );
}

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Avatar from '../components/Avatar.jsx';
import ProfileStatistics from '../components/ProfileStatistics.jsx';
import UserRatingCard from '../components/UserRatingCard.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { userApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { roleLabel } from '../utils/labels';
import { githubProfileUrl } from '../utils/github';
import { formatDateTime } from '../utils/data';
import { logger } from '../utils/logger';

export default function PublicProfilePage() {
  const { id } = useParams();
  const { user: currentUser } = useAuth();
  const { t, locale } = useTranslation();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const isOwnProfile = Number(id) === currentUser?.user_id;

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError('');

      try {
        const { data } = await userApi.getPublicProfile(id);

        if (active) {
          setProfile(data.profile);
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('public_profile_load_failed', { user_id: id, message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [id, t]);

  if (loading) {
    return <LoadingState>{t('publicProfile.loading')}</LoadingState>;
  }

  if (error || !profile) {
    return (
      <section className="stack">
        <PageHeader title={t('publicProfile.title')} />
        <Alert type="error">{error || t('publicProfile.notFound')}</Alert>
      </section>
    );
  }

  const { user, rating, projects, activity_summary: activitySummary } = profile;
  const githubUrl = githubProfileUrl(user.github_username);

  return (
    <section className="stack public-profile-page">
      <PageHeader
        title={t('publicProfile.title')}
        description={isOwnProfile ? t('publicProfile.ownDescription') : t('publicProfile.description')}
      />

      {isOwnProfile ? (
        <div className="panel dashboard-card">
          <Link className="button secondary" to="/profile">{t('publicProfile.editProfile')}</Link>
        </div>
      ) : null}

      <div className="panel dashboard-card public-profile-hero">
        <Avatar user={user} name={user.name} size="lg" />
        <div className="public-profile-hero-copy">
          <h1>{user.name}</h1>
          <p className="muted">{roleLabel(user.role, t)}</p>
          {user.bio ? <p className="public-profile-bio">{user.bio}</p> : null}
          <div className="meta-list">
            <span>
              {t('publicProfile.joined', {
                date: formatDateTime(user.created_at, locale),
              })}
            </span>
            {githubUrl ? (
              <a href={githubUrl} target="_blank" rel="noreferrer">
                {t('publicProfile.githubLink', { username: user.github_username })}
              </a>
            ) : null}
          </div>
        </div>
      </div>

      {user.contact_summary?.length ? (
        <section className="panel dashboard-card">
          <h2>{t('profile.contacts.summaryTitle')}</h2>
          <div className="meta-list contact-list">
            {user.contact_summary.map((item) => (
              <span key={`${item.type}-${item.value}`}>
                <strong>{t(`profile.contacts.${item.type}`)}:</strong> {item.value}
              </span>
            ))}
          </div>
        </section>
      ) : (
        <section className="panel dashboard-card">
          <h2>{t('profile.contacts.summaryTitle')}</h2>
          <p className="muted">{t('publicProfile.noContacts')}</p>
        </section>
      )}

      <UserRatingCard rating={rating} />

      <section className="panel dashboard-card">
        <h2>{t('publicProfile.statisticsTitle')}</h2>
        <ProfileStatistics role={user.role} statistics={activitySummary} />
      </section>

      {rating.history?.length ? (
        <section className="panel dashboard-card">
          <h2>{t('publicProfile.historyTitle')}</h2>
          <div className="table-list">
            {rating.history.map((entry, index) => (
              <article className="table-row" key={`${entry.project_name}-${entry.vacancy_title}-${index}`}>
                <div>
                  <strong>{entry.project_name}</strong>
                  <p className="muted">{entry.vacancy_title}</p>
                </div>
                <div className="rating-history-score">
                  {t('publicProfile.historyScore', { score: entry.score })}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section className="panel dashboard-card">
        <h2>{t('publicProfile.projectsTitle')}</h2>
        {projects?.length ? (
          <div className="table-list">
            {projects.map((project) => (
              <article className="table-row" key={`${project.project_id}-${project.relationship}`}>
                <div>
                  <Link to={`/projects/${project.project_id}`}>
                    <strong>{project.name}</strong>
                  </Link>
                  <p className="muted">
                    {t(`publicProfile.projectRelationship.${project.relationship}`)}
                    {project.role_in_project ? ` · ${project.role_in_project}` : ''}
                    {project.open_vacancy_count !== undefined
                      ? ` · ${t('publicProfile.openVacancies', { count: project.open_vacancy_count })}`
                      : ''}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState>{t('publicProfile.noProjects')}</EmptyState>
        )}
      </section>
    </section>
  );
}

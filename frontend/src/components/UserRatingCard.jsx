import { useTranslation } from '../hooks/useTranslation';

function ratingTone(value) {
  if (value === null || value === undefined) {
    return 'muted';
  }

  if (value >= 8) {
    return 'excellent';
  }

  if (value >= 6) {
    return 'good';
  }

  if (value >= 4) {
    return 'average';
  }

  return 'low';
}

export default function UserRatingCard({ rating }) {
  const { t } = useTranslation();

  if (!rating) {
    return null;
  }

  const tone = ratingTone(rating.value);
  const hasScore = rating.value !== null && rating.value !== undefined;

  return (
    <section className="panel dashboard-card rating-card">
      <div className="rating-card-header">
        <div>
          <h2>{t('publicProfile.ratingTitle')}</h2>
          <p className="muted">{t('publicProfile.ratingDescription')}</p>
        </div>
        <div className={`rating-score rating-score--${tone}`}>
          {hasScore ? (
            <>
              <span className="rating-score-value">{rating.value}</span>
              <span className="rating-score-scale">/{rating.scale_max || 10}</span>
            </>
          ) : (
            <span className="rating-score-empty">{t('publicProfile.ratingUnavailable')}</span>
          )}
        </div>
      </div>

      <div className="rating-meta">
        <span>{t('publicProfile.averageScore', { score: rating.average_score ?? '—' })}</span>
        <span>{t('publicProfile.sampleSize', { count: rating.sample_size || 0 })}</span>
      </div>

      {rating.badges?.length ? (
        <div className="badge-row">
          {rating.badges.map((badge) => (
            <span className="profile-badge" key={badge}>
              {t(`publicProfile.badges.${badge}`)}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

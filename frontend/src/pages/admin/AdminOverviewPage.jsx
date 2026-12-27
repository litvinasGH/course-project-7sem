import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import { LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useTranslation } from '../../hooks/useTranslation';
import { logger } from '../../utils/logger';

const OVERVIEW_STATS = [
  { key: 'total_users', labelKey: 'admin.overview.totalUsers' },
  { key: 'active_users', labelKey: 'admin.overview.activeUsers' },
  { key: 'blocked_users', labelKey: 'admin.overview.blockedUsers' },
  { key: 'projects', labelKey: 'admin.overview.projects' },
  { key: 'vacancies', labelKey: 'admin.overview.vacancies' },
  { key: 'applications', labelKey: 'admin.overview.applications' },
  { key: 'interviews', labelKey: 'admin.overview.interviews' },
];

export default function AdminOverviewPage() {
  const { t } = useTranslation();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOverview() {
      setLoading(true);
      setError('');

      try {
        const { data } = await adminApi.overview();

        if (active) {
          setOverview(data.overview || {});
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('admin_overview_load_failed', { message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadOverview();

    return () => {
      active = false;
    };
  }, [t]);

  return (
    <section className="stack">
      <PageHeader
        title={t('admin.overview.title')}
        description={t('admin.overview.description')}
      />

      <Alert type="error">{error}</Alert>

      {loading ? (
        <LoadingState>{t('admin.overview.loading')}</LoadingState>
      ) : (
        <>
          <div className="stats-grid admin-stats-grid">
            {OVERVIEW_STATS.map((stat) => (
              <div className="stat-item" key={stat.key}>
                <span className="stat-item-value">{overview?.[stat.key] ?? 0}</span>
                <span className="stat-item-label">{t(stat.labelKey)}</span>
              </div>
            ))}
          </div>

          <div className="panel dashboard-card">
            <div className="button-row">
              <Link className="button secondary" to="/admin/users">
                {t('admin.overview.manageUsers')}
              </Link>
              <Link className="button secondary" to="/admin/projects">
                {t('admin.overview.manageProjects')}
              </Link>
              <Link className="button secondary" to="/admin/vacancies">
                {t('admin.overview.manageVacancies')}
              </Link>
              <Link className="button secondary" to="/admin/tags">
                {t('admin.overview.manageTags')}
              </Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

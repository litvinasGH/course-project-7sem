import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import ListToolbar from '../components/ListToolbar.jsx';
import Pagination from '../components/Pagination.jsx';
import UserLink from '../components/UserLink.jsx';
import ProjectCover from '../components/ProjectCover.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { loadProjectList } from '../api/loaders';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { isCandidate, isManager } from '../utils/roles';
import { compactText } from '../utils/data';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { logger } from '../utils/logger';

export default function ProjectsPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('common.sortNewest') },
    { value: 'oldest', label: t('common.sortOldest') },
    { value: 'name_asc', label: t('common.sortNameAsc') },
    { value: 'name_desc', label: t('common.sortNameDesc') },
  ]), [t]);

  async function loadProjects() {
    setLoading(true);
    setError('');

    try {
      const data = await loadProjectList({
        q: debouncedSearch,
        sort,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      });
      setProjects(data.items);
      setPagination(data.pagination);
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('projects_load_failed', { message: text });
      setError(text);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, [debouncedSearch, sort, offset]);

  function handleSearchChange(value) {
    setSearch(value);
    setOffset(0);
  }

  function handleSortChange(value) {
    setSort(value);
    setOffset(0);
  }

  const title = isManager(user) ? t('projects.myTitle') : t('projects.openTitle');
  const description = isManager(user) ? t('projects.myDescription') : t('projects.openDescription');

  return (
    <section className="stack">
      <PageHeader
        title={title}
        description={description}
        actions={isManager(user) ? (
          <Link className="button primary" to="/projects/new">{t('projects.newProject')}</Link>
        ) : null}
      />

      <ListToolbar
        searchValue={search}
        onSearchChange={handleSearchChange}
        sortValue={sort}
        onSortChange={handleSortChange}
        sortOptions={sortOptions}
        searchPlaceholder={t('projects.searchPlaceholder')}
      />

      <Alert type="error">{error}</Alert>

      {loading ? (
        <LoadingState>{t('projects.loading')}</LoadingState>
      ) : projects.length ? (
        <div className="grid-list">
          {projects.map((project) => (
            <article className="project-card card dashboard-card" key={project.project_id}>
              <ProjectCover project={project} compact />
              <div className="project-card-body">
                <div className="project-card-header">
                  <h2>{project.name}</h2>
                  {project.open_vacancy_count > 0 && (
                    <span className="status-badge">
                      {t('projects.openVacancies', { count: project.open_vacancy_count })}
                    </span>
                  )}
                </div>
                <p className="muted">{compactText(project.description, t('common.noDescription'))}</p>
                {project.owner && (
                  <div className="project-card-owner">
                    <span className="meta">
                      {t('projects.ownerLabel')}{' '}
                      <UserLink user={project.owner} name={project.owner.name} avatarSize="sm" />
                    </span>
                  </div>
                )}
                <Link className="button secondary" to={`/projects/${project.project_id}`}>
                  {t('projects.viewVacancies')}
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title={t('projects.emptyTitle')}>
          {isManager(user) ? t('projects.emptyManager') : t('projects.emptyCandidate')}
          {isManager(user) && (
            <p>
              <Link className="button primary" to="/projects/new">{t('projects.createProject')}</Link>
            </p>
          )}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}
    </section>
  );
}

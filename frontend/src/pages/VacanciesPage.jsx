import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import ListToolbar from '../components/ListToolbar.jsx';
import Pagination from '../components/Pagination.jsx';
import ProjectCover from '../components/ProjectCover.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { TagBadge } from '../components/TagChips.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { tagApi, vacancyApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { asArray, compactText } from '../utils/data';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { logger } from '../utils/logger';

export default function VacanciesPage() {
  const { t } = useTranslation();
  const [vacancies, setVacancies] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [tags, setTags] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [selectedTags, setSelectedTags] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('common.sortNewest') },
    { value: 'oldest', label: t('common.sortOldest') },
    { value: 'title_asc', label: t('common.sortTitleAsc') },
    { value: 'title_desc', label: t('common.sortTitleDesc') },
  ]), [t]);

  useEffect(() => {
    tagApi.list()
      .then(({ data }) => setTags(asArray(data.tags)))
      .catch((err) => logger.warn('tags_load_failed', { message: getApiError(err, t) }));
  }, [t]);

  useEffect(() => {
    let active = true;

    async function loadVacancies() {
      setLoading(true);
      setError('');

      try {
        const { data } = await vacancyApi.search({
          q: debouncedSearch,
          sort,
          tags: selectedTags.join(','),
          limit: DEFAULT_PAGE_LIMIT,
          offset,
        });

        if (active) {
          setVacancies(asArray(data.vacancies));
          setPagination(normalizePagination(data.pagination));
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('vacancies_search_failed', { message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadVacancies();

    return () => {
      active = false;
    };
  }, [debouncedSearch, sort, selectedTags, offset, t]);

  function handleSearchChange(value) {
    setSearch(value);
    setOffset(0);
  }

  function handleSortChange(value) {
    setSort(value);
    setOffset(0);
  }

  function toggleTag(tagName) {
    setSelectedTags((current) => (
      current.includes(tagName)
        ? current.filter((entry) => entry !== tagName)
        : [...current, tagName]
    ));
    setOffset(0);
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('vacancies.browseTitle')}
        description={t('vacancies.browseDescription')}
        actions={<Link className="button secondary" to="/projects">{t('vacancies.browseProjects')}</Link>}
      />

      <ListToolbar
        searchValue={search}
        onSearchChange={handleSearchChange}
        sortValue={sort}
        onSortChange={handleSortChange}
        sortOptions={sortOptions}
        tags={tags}
        selectedTags={selectedTags}
        onToggleTag={toggleTag}
        searchPlaceholder={t('vacancies.searchPlaceholder')}
      />

      <Alert type="error">{error}</Alert>

      {loading ? (
        <LoadingState>{t('vacancies.loading')}</LoadingState>
      ) : vacancies.length ? (
        <div className="grid-list">
          {vacancies.map((vacancy) => (
            <article className="card dashboard-card vacancy-card" key={vacancy.vacancy_id}>
              {vacancy.project ? <ProjectCover project={vacancy.project} compact /> : null}
              <div className="vacancy-card-body">
                <div className="card-header">
                  <h2>{vacancy.title}</h2>
                  <StatusBadge status={vacancy.status} />
                </div>
                <p className="muted">{vacancy.project?.name}</p>
                <p className="muted">{compactText(vacancy.description, t('common.noDescription'))}</p>
                {vacancy.tags?.length ? (
                  <div className="tag-chip-list">
                    {vacancy.tags.map((tag) => (
                      <TagBadge key={tag.name} tag={tag} />
                    ))}
                  </div>
                ) : null}
                <Link
                  className="button secondary"
                  to={`/vacancies/${vacancy.vacancy_id}`}
                  state={{ vacancy, project: vacancy.project }}
                >
                  {t('vacancies.openVacancy')}
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title={t('vacancies.emptyTitle')}>{t('vacancies.emptyDescription')}</EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}
    </section>
  );
}

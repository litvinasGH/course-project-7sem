import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
import Pagination from '../../components/Pagination.jsx';
import ProjectCover from '../../components/ProjectCover.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { TagBadge } from '../../components/TagChips.jsx';
import UserLink from '../../components/UserLink.jsx';
import { EmptyState, LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useTranslation } from '../../hooks/useTranslation';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { compactText, formatDateTime } from '../../utils/data';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../../utils/pagination';
import {
  buildQueryParams,
  moderationLabel,
  moderationTone,
  normalizeAdminListResponse,
} from '../../utils/admin';
import { logger } from '../../utils/logger';

const MODERATION_VALUES = ['all', 'visible', 'hidden'];
const SORT_VALUES = ['newest', 'oldest', 'name_asc', 'name_desc'];

export default function AdminProjectsPage() {
  const { t, locale } = useTranslation();
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [moderation, setModeration] = useState('all');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('admin.projects.sortNewest') },
    { value: 'oldest', label: t('admin.projects.sortOldest') },
    { value: 'name_asc', label: t('admin.projects.sortNameAsc') },
    { value: 'name_desc', label: t('admin.projects.sortNameDesc') },
  ]), [t]);

  async function loadProjects({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const { data } = await adminApi.projects(buildQueryParams({
        q: debouncedSearch,
        moderation_status: moderation,
        sort,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      }));
      const {
        items,
        pagination: nextPagination,
        nextOffset,
      } = normalizeAdminListResponse(data, 'projects');

      setProjects(items);
      setPagination(nextPagination);

      if (nextOffset !== null) {
        setOffset(nextOffset);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_projects_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadProjects();
  }, [debouncedSearch, moderation, sort, offset, t]);

  function openModerationDialog(project, nextStatus) {
    setError('');
    setMessage('');
    setReason('');
    setDialog({ project, nextStatus });
  }

  async function confirmModeration() {
    if (!dialog || busy) {
      return;
    }

    const { project, nextStatus } = dialog;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        moderation_status: nextStatus,
        ...(nextStatus === 'HIDDEN' && reason.trim() ? { reason: reason.trim() } : {}),
      };
      await adminApi.moderateProject(project.project_id, payload);
      setMessage(t(nextStatus === 'HIDDEN' ? 'admin.moderation.projectHidden' : 'admin.moderation.projectRestored'));
      setDialog(null);
      setReason('');
      await loadProjects({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_project_moderation_failed', {
        project_id: project.project_id,
        message: text,
      });
      setDialog(null);
      setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('admin.projects.title')}
        description={t('admin.projects.description')}
      />

      <div className="panel dashboard-card form-grid admin-filters">
        <Field label={t('common.search')}>
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
            placeholder={t('admin.projects.searchPlaceholder')}
          />
        </Field>
        <Field label={t('admin.projects.moderationFilter')}>
          <select
            value={moderation}
            onChange={(event) => {
              setModeration(event.target.value);
              setOffset(0);
            }}
          >
            {MODERATION_VALUES.map((value) => (
              <option key={value} value={value}>
                {value === 'all'
                  ? t('admin.projects.moderationAll')
                  : value === 'visible'
                    ? t('admin.projects.moderationVisible')
                    : t('admin.projects.moderationHidden')}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('common.sort')}>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setOffset(0);
            }}
          >
            {SORT_VALUES.map((value) => {
              const option = sortOptions.find((entry) => entry.value === value);
              return (
                <option key={value} value={value}>
                  {option?.label || value}
                </option>
              );
            })}
          </select>
        </Field>
      </div>

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading ? (
        <LoadingState>{t('admin.projects.loading')}</LoadingState>
      ) : projects.length ? (
        <div className="grid-list">
          {projects.map((project) => {
            const isHidden = project.moderation_status === 'hidden';

            return (
              <article className="project-card card dashboard-card" key={project.project_id}>
                <ProjectCover project={project} compact />
                <div className="project-card-body">
                  <div className="project-card-header">
                    <h2>{project.name}</h2>
                    <StatusBadge tone={moderationTone(project.moderation_status)}>
                      {moderationLabel(project.moderation_status, t)}
                    </StatusBadge>
                  </div>
                  <p className="muted">
                    {compactText(project.description, t('common.noDescription'))}
                  </p>
                  {project.owner ? (
                    <div className="project-card-owner">
                      <span className="meta">
                        {t('admin.projects.owner')}:{' '}
                        <UserLink user={project.owner} name={project.owner.name} avatarSize="sm" />
                      </span>
                    </div>
                  ) : null}
                  {project.tags?.length ? (
                    <div className="tag-chip-list">
                      {project.tags.map((tag) => (
                        <TagBadge key={tag.slug || tag.name} tag={tag} />
                      ))}
                    </div>
                  ) : null}
                  <div className="meta-list">
                    <span>
                      {t('admin.projects.openVacancies', {
                        count: project.open_vacancy_count ?? 0,
                      })}
                    </span>
                    <span>
                      {t('admin.projects.totalVacancies', {
                        count: project.vacancies_count ?? 0,
                      })}
                    </span>
                    <span>
                      {t('admin.projects.created', {
                        date: formatDateTime(project.created_at, locale) || t('common.invalidDate'),
                      })}
                    </span>
                  </div>
                  <div className="button-row">
                    <Link className="button secondary" to={`/admin/projects/${project.project_id}`}>
                      {t('admin.common.details')}
                    </Link>
                    <button
                      type="button"
                      className={`button ${isHidden ? 'secondary' : 'danger'}`}
                      onClick={() => openModerationDialog(
                        project,
                        isHidden ? 'VISIBLE' : 'HIDDEN',
                      )}
                    >
                      {isHidden ? t('admin.moderation.restore') : t('admin.moderation.hide')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('admin.projects.emptyTitle')}>
          {t('admin.projects.emptyDescription')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={t(dialog?.nextStatus === 'HIDDEN'
          ? 'admin.moderation.hideProjectTitle'
          : 'admin.moderation.restoreProjectTitle')}
        description={t(dialog?.nextStatus === 'HIDDEN'
          ? 'admin.moderation.hideProjectDescription'
          : 'admin.moderation.restoreProjectDescription')}
        confirmLabel={t(dialog?.nextStatus === 'HIDDEN'
          ? 'admin.moderation.hide'
          : 'admin.moderation.restore')}
        confirmVariant={dialog?.nextStatus === 'HIDDEN' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={confirmModeration}
        onCancel={() => {
          if (!busy) {
            setDialog(null);
            setReason('');
          }
        }}
      >
        {dialog?.nextStatus === 'HIDDEN' ? (
          <Field label={t('admin.moderation.reasonLabel')}>
            <textarea
              rows={3}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t('admin.common.reasonPlaceholder')}
            />
          </Field>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

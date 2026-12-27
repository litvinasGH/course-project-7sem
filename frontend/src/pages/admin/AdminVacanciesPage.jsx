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
const STATUS_VALUES = ['all', 'open', 'closed', 'paused', 'archived'];
const SORT_VALUES = ['newest', 'oldest', 'title_asc', 'title_desc'];

export default function AdminVacanciesPage() {
  const { t, locale } = useTranslation();
  const [vacancies, setVacancies] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [moderation, setModeration] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('admin.vacancies.sortNewest') },
    { value: 'oldest', label: t('admin.vacancies.sortOldest') },
    { value: 'title_asc', label: t('admin.vacancies.sortTitleAsc') },
    { value: 'title_desc', label: t('admin.vacancies.sortTitleDesc') },
  ]), [t]);

  async function loadVacancies({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const { data } = await adminApi.vacancies(buildQueryParams({
        q: debouncedSearch,
        moderation_status: moderation,
        status: status === 'all' ? undefined : status.toUpperCase(),
        sort,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      }));
      const {
        items,
        pagination: nextPagination,
        nextOffset,
      } = normalizeAdminListResponse(data, 'vacancies');

      setVacancies(items);
      setPagination(nextPagination);

      if (nextOffset !== null) {
        setOffset(nextOffset);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_vacancies_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadVacancies();
  }, [debouncedSearch, moderation, status, sort, offset, t]);

  function openModerationDialog(vacancy, nextStatus) {
    setError('');
    setMessage('');
    setReason('');
    setDialog({ vacancy, nextStatus });
  }

  async function confirmModeration() {
    if (!dialog || busy) {
      return;
    }

    const { vacancy, nextStatus } = dialog;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        moderation_status: nextStatus,
        ...(nextStatus === 'HIDDEN' && reason.trim() ? { reason: reason.trim() } : {}),
      };
      await adminApi.moderateVacancy(vacancy.vacancy_id, payload);
      setMessage(t(nextStatus === 'HIDDEN'
        ? 'admin.moderation.vacancyHidden'
        : 'admin.moderation.vacancyRestored'));
      setDialog(null);
      setReason('');
      await loadVacancies({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_vacancy_moderation_failed', {
        vacancy_id: vacancy.vacancy_id,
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
        title={t('admin.vacancies.title')}
        description={t('admin.vacancies.description')}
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
            placeholder={t('admin.vacancies.searchPlaceholder')}
          />
        </Field>
        <Field label={t('admin.vacancies.moderationFilter')}>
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
                  ? t('admin.vacancies.moderationAll')
                  : value === 'visible'
                    ? t('admin.vacancies.moderationVisible')
                    : t('admin.vacancies.moderationHidden')}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('admin.vacancies.statusFilter')}>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            {STATUS_VALUES.map((value) => (
              <option key={value} value={value}>
                {value === 'all' ? t('admin.vacancies.statusAll') : t(`status.${value}`)}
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
        <LoadingState>{t('admin.vacancies.loading')}</LoadingState>
      ) : vacancies.length ? (
        <div className="grid-list">
          {vacancies.map((vacancy) => {
            const isHidden = vacancy.moderation_status === 'hidden';

            return (
              <article className="card dashboard-card vacancy-card" key={vacancy.vacancy_id}>
                {vacancy.project ? <ProjectCover project={vacancy.project} compact /> : null}
                <div className="vacancy-card-body">
                  <div className="card-header">
                    <h2>{vacancy.title}</h2>
                    <div className="badge-row">
                      <StatusBadge status={vacancy.status} />
                      <StatusBadge tone={moderationTone(vacancy.moderation_status)}>
                        {moderationLabel(vacancy.moderation_status, t)}
                      </StatusBadge>
                    </div>
                  </div>
                  {vacancy.project ? (
                    <p className="muted">
                      {t('admin.vacancies.project')}: {vacancy.project.name}
                      {vacancy.project.owner ? (
                        <>
                          {' · '}
                          <UserLink
                            user={vacancy.project.owner}
                            name={vacancy.project.owner.name}
                            avatarSize="sm"
                          />
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  <p className="muted">
                    {compactText(vacancy.description, t('common.noDescription'))}
                  </p>
                  {vacancy.tags?.length ? (
                    <div className="tag-chip-list">
                      {vacancy.tags.map((tag) => (
                        <TagBadge key={tag.slug || tag.name} tag={tag} />
                      ))}
                    </div>
                  ) : null}
                  <div className="meta-list">
                    <span>
                      {t('admin.vacancies.applicationsCount', {
                        count: vacancy.applications_count ?? 0,
                      })}
                    </span>
                    <span>
                      {t('admin.vacancies.created', {
                        date: formatDateTime(vacancy.created_at, locale) || t('common.invalidDate'),
                      })}
                    </span>
                  </div>
                  <div className="button-row">
                    <Link
                      className="button secondary"
                      to={`/admin/vacancies/${vacancy.vacancy_id}`}
                    >
                      {t('admin.common.details')}
                    </Link>
                    <button
                      type="button"
                      className={`button ${isHidden ? 'secondary' : 'danger'}`}
                      onClick={() => openModerationDialog(
                        vacancy,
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
        <EmptyState title={t('admin.vacancies.emptyTitle')}>
          {t('admin.vacancies.emptyDescription')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={t(dialog?.nextStatus === 'HIDDEN'
          ? 'admin.moderation.hideVacancyTitle'
          : 'admin.moderation.restoreVacancyTitle')}
        description={t(dialog?.nextStatus === 'HIDDEN'
          ? 'admin.moderation.hideVacancyDescription'
          : 'admin.moderation.restoreVacancyDescription')}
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

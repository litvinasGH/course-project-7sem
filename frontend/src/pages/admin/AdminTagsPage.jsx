import { useEffect, useMemo, useState } from 'react';
import Alert from '../../components/Alert.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { EmptyState, LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useTranslation } from '../../hooks/useTranslation';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../../utils/pagination';
import { buildQueryParams, normalizeAdminListResponse } from '../../utils/admin';
import { logger } from '../../utils/logger';

const AVAILABILITY_VALUES = ['all', 'active', 'inactive'];
const SORT_VALUES = ['newest', 'oldest', 'name_asc', 'name_desc'];

export default function AdminTagsPage() {
  const { t } = useTranslation();
  const [tags, setTags] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('all');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [createName, setCreateName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [savingId, setSavingId] = useState(null);
  const [availabilityDialog, setAvailabilityDialog] = useState(null);
  const [toggling, setToggling] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const sortOptions = useMemo(() => ([
    { value: 'newest', label: t('admin.tags.sortNewest') },
    { value: 'oldest', label: t('admin.tags.sortOldest') },
    { value: 'name_asc', label: t('admin.tags.sortNameAsc') },
    { value: 'name_desc', label: t('admin.tags.sortNameDesc') },
  ]), [t]);

  async function loadTags({ silent = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError('');
    }

    try {
      const { data } = await adminApi.tags(buildQueryParams({
        q: debouncedSearch,
        availability,
        sort,
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      }));
      const {
        items,
        pagination: nextPagination,
        nextOffset,
      } = normalizeAdminListResponse(data, 'tags');

      setTags(items);
      setPagination(nextPagination);

      if (nextOffset !== null) {
        setOffset(nextOffset);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_tags_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadTags();
  }, [debouncedSearch, availability, sort, offset, t]);

  async function createTag(event) {
    event.preventDefault();

    const name = createName.trim();

    if (!name) {
      setError(t('admin.tags.nameRequired'));
      return;
    }

    setCreating(true);
    setError('');
    setMessage('');

    try {
      await adminApi.createTag({ display_name: name });
      setCreateName('');
      setMessage(t('admin.tags.created'));
      setOffset(0);
      await loadTags({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_tag_create_failed', { message: text });
      setError(text);
    } finally {
      setCreating(false);
    }
  }

  function startEdit(tag) {
    setError('');
    setMessage('');
    setEditingId(tag.tag_id);
    setEditName(tag.display_name || tag.label || tag.name || '');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
  }

  async function saveEdit(tag) {
    const name = editName.trim();

    if (!name) {
      setError(t('admin.tags.nameRequired'));
      return;
    }

    setSavingId(tag.tag_id);
    setError('');
    setMessage('');

    try {
      await adminApi.updateTag(tag.tag_id, { display_name: name });
      setEditingId(null);
      setEditName('');
      setMessage(t('admin.tags.updated'));
      await loadTags({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_tag_update_failed', { tag_id: tag.tag_id, message: text });
      setError(text);
    } finally {
      setSavingId(null);
    }
  }

  function openAvailabilityDialog(tag) {
    setError('');
    setMessage('');
    setAvailabilityDialog({
      tag,
      nextActive: tag.is_active === false,
    });
  }

  async function confirmAvailability() {
    if (!availabilityDialog || toggling) {
      return;
    }

    const { tag, nextActive } = availabilityDialog;

    setToggling(true);
    setError('');
    setMessage('');

    try {
      await adminApi.setTagAvailability(tag.tag_id, nextActive);
      setMessage(t(nextActive ? 'admin.tags.activated' : 'admin.tags.deactivated'));
      setAvailabilityDialog(null);
      await loadTags({ silent: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('admin_tag_availability_failed', {
        tag_id: tag.tag_id,
        message: text,
      });
      setAvailabilityDialog(null);
      setError(text);
    } finally {
      setToggling(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('admin.tags.title')}
        description={t('admin.tags.description')}
      />

      <form className="panel dashboard-card stack" onSubmit={createTag}>
        <h2>{t('admin.tags.createTitle')}</h2>
        <div className="admin-inline-form">
          <Field
            label={t('admin.tags.createLabel')}
            hint={t('admin.tags.createHint')}
          >
            <input
              type="text"
              value={createName}
              onChange={(event) => setCreateName(event.target.value)}
              placeholder={t('admin.tags.createPlaceholder')}
              maxLength={120}
            />
          </Field>
          <button
            type="submit"
            className="button primary"
            disabled={creating || !createName.trim()}
          >
            {creating ? t('admin.tags.creating') : t('admin.tags.createSubmit')}
          </button>
        </div>
      </form>

      <div className="panel dashboard-card form-grid admin-filters">
        <Field label={t('common.search')}>
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
            placeholder={t('admin.tags.searchPlaceholder')}
          />
        </Field>
        <Field label={t('admin.tags.availabilityFilter')}>
          <select
            value={availability}
            onChange={(event) => {
              setAvailability(event.target.value);
              setOffset(0);
            }}
          >
            {AVAILABILITY_VALUES.map((value) => (
              <option key={value} value={value}>
                {value === 'all'
                  ? t('admin.tags.availabilityAll')
                  : value === 'active'
                    ? t('admin.tags.availabilityActive')
                    : t('admin.tags.availabilityInactive')}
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
        <LoadingState>{t('admin.tags.loading')}</LoadingState>
      ) : tags.length ? (
        <div className="table-list">
          {tags.map((tag) => {
            const displayName = tag.display_name || tag.label || tag.name || tag.slug;
            const isEditing = editingId === tag.tag_id;
            const isSaving = savingId === tag.tag_id;
            const isActive = tag.is_active !== false;

            return (
              <article className="table-row admin-row" key={tag.tag_id}>
                <div className="admin-row-main">
                  {isEditing ? (
                    <div className="admin-tag-edit">
                      <Field label={t('admin.tags.editLabel', { name: displayName })}>
                        <input
                          type="text"
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={120}
                          disabled={isSaving}
                        />
                      </Field>
                    </div>
                  ) : (
                    <div>
                      <div className="admin-row-title">
                        <strong>{displayName}</strong>
                        <StatusBadge tone={isActive ? 'success' : 'danger'}>
                          {t(isActive ? 'admin.tags.active' : 'admin.tags.inactive')}
                        </StatusBadge>
                      </div>
                      <div className="meta-list">
                        <span>{t('admin.tags.slug')}: {tag.slug || tag.name}</span>
                        <span>
                          {t('admin.tags.usageCount', {
                            projects: tag.project_count ?? 0,
                            vacancies: tag.vacancy_count ?? 0,
                          })}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="button-row admin-row-actions">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => saveEdit(tag)}
                        disabled={isSaving || !editName.trim()}
                      >
                        {isSaving ? t('admin.tags.saving') : t('admin.tags.save')}
                      </button>
                      <button
                        type="button"
                        className="button secondary"
                        onClick={cancelEdit}
                        disabled={isSaving}
                      >
                        {t('admin.tags.cancel')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() => startEdit(tag)}
                        disabled={Boolean(savingId)}
                      >
                        {t('admin.tags.edit')}
                      </button>
                      <button
                        type="button"
                        className={`button ${isActive ? 'danger' : 'secondary'}`}
                        onClick={() => openAvailabilityDialog(tag)}
                        disabled={Boolean(savingId)}
                      >
                        {t(isActive ? 'admin.tags.deactivate' : 'admin.tags.activate')}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('admin.tags.emptyTitle')}>
          {t('admin.tags.emptyDescription')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(availabilityDialog)}
        title={t(availabilityDialog?.nextActive
          ? 'admin.tags.activateTitle'
          : 'admin.tags.deactivateTitle')}
        description={t(availabilityDialog?.nextActive
          ? 'admin.tags.activateDescription'
          : 'admin.tags.deactivateDescription', {
          name: availabilityDialog?.tag?.display_name
            || availabilityDialog?.tag?.label
            || availabilityDialog?.tag?.name
            || '',
        })}
        confirmLabel={t(availabilityDialog?.nextActive
          ? 'admin.tags.activate'
          : 'admin.tags.deactivate')}
        confirmVariant={availabilityDialog?.nextActive ? 'primary' : 'danger'}
        busy={toggling}
        onConfirm={confirmAvailability}
        onCancel={() => {
          if (!toggling) {
            setAvailabilityDialog(null);
          }
        }}
      />
    </section>
  );
}

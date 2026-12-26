import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Field from '../components/Field.jsx';
import ListToolbar from '../components/ListToolbar.jsx';
import Pagination from '../components/Pagination.jsx';
import ProjectCover from '../components/ProjectCover.jsx';
import ProjectCoverUpload from '../components/ProjectCoverUpload.jsx';
import ProjectMemberCard from '../components/ProjectMemberCard.jsx';
import TagChips, { TagBadge } from '../components/TagChips.jsx';
import VacancyForm, { vacancyFormFromVacancy, vacancyFormToPayload } from '../components/VacancyForm.jsx';
import UserSearchSelect from '../components/UserSearchSelect.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { projectApi, tagApi } from '../api/endpoints';
import { loadProjectWithVacancies } from '../api/loaders';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { asArray, compactText } from '../utils/data';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { isManager, ownsProject } from '../utils/roles';
import { logger } from '../utils/logger';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [project, setProject] = useState(null);
  const [vacancies, setVacancies] = useState([]);
  const [vacancyPagination, setVacancyPagination] = useState(() => normalizePagination(null));
  const [vacancyOffset, setVacancyOffset] = useState(0);
  const [form, setForm] = useState(vacancyFormFromVacancy(null));
  const [projectForm, setProjectForm] = useState({ name: '', description: '', tags: [] });
  const [projectSaving, setProjectSaving] = useState(false);
  const [allTags, setAllTags] = useState([]);
  const [vacancySearch, setVacancySearch] = useState('');
  const [vacancySort, setVacancySort] = useState('newest');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedVacancySearch = useDebouncedValue(vacancySearch, 300);
  const [submitting, setSubmitting] = useState(false);
  const [members, setMembers] = useState([]);
  const [membersPagination, setMembersPagination] = useState(() => normalizePagination(null));
  const [membersOffset, setMembersOffset] = useState(0);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberForm, setMemberForm] = useState({ user: null, role_in_project: '' });
  const [memberSubmitting, setMemberSubmitting] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState(null);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  const canManage = isManager(user) && ownsProject(user, project);

  const vacancySortOptions = useMemo(() => ([
    { value: 'newest', label: t('common.sortNewest') },
    { value: 'oldest', label: t('common.sortOldest') },
    { value: 'title_asc', label: t('common.sortTitleAsc') },
    { value: 'title_desc', label: t('common.sortTitleDesc') },
  ]), [t]);

  async function loadProjectAndVacancies() {
    setLoading(true);
    setError('');

    try {
      const data = await loadProjectWithVacancies(id, {
        q: debouncedVacancySearch,
        sort: vacancySort,
        limit: DEFAULT_PAGE_LIMIT,
        offset: vacancyOffset,
      });
      setProject(data.project);
      setVacancies(data.vacancies);
      setVacancyPagination(data.pagination);
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('project_details_load_failed', { project_id: id, message: text });
      setError(text);
    } finally {
      setLoading(false);
    }
  }

  async function loadMembers() {
    setMembersLoading(true);

    try {
      const { data: membersData } = await projectApi.members(id, {
        limit: DEFAULT_PAGE_LIMIT,
        offset: membersOffset,
      });
      const items = asArray(membersData.members);
      const nextPagination = normalizePagination(membersData.pagination);

      if (!items.length && membersOffset > 0 && nextPagination.total > 0) {
        const lastOffset = Math.floor((nextPagination.total - 1) / DEFAULT_PAGE_LIMIT)
          * DEFAULT_PAGE_LIMIT;

        if (lastOffset !== membersOffset) {
          setMembersOffset(lastOffset);
          return;
        }
      }

      setMembers(items);
      setMembersPagination(nextPagination);
    } catch (membersErr) {
      logger.warn('project_members_load_failed', {
        project_id: id,
        message: getApiError(membersErr, t),
      });
      setMembers([]);
      setMembersPagination(normalizePagination(null));
    } finally {
      setMembersLoading(false);
    }
  }

  useEffect(() => {
    loadProjectAndVacancies();
  }, [id, debouncedVacancySearch, vacancySort, vacancyOffset]);

  useEffect(() => {
    loadMembers();
  }, [id, membersOffset, t]);

  function handleVacancySearchChange(value) {
    setVacancySearch(value);
    setVacancyOffset(0);
  }

  function handleVacancySortChange(value) {
    setVacancySort(value);
    setVacancyOffset(0);
  }

  useEffect(() => {
    tagApi.list()
      .then(({ data }) => setAllTags(asArray(data.tags)))
      .catch((err) => logger.warn('tags_load_failed', { message: getApiError(err, t) }));
  }, [t]);

  useEffect(() => {
    if (project) {
      setProjectForm({
        name: project.name,
        description: project.description || '',
        tags: project.tags?.map((tag) => tag.name) || [],
      });
    }
  }, [project?.project_id, project?.updated_at]);

  function toggleVacancyTag(tagName) {
    setForm((current) => ({
      ...current,
      tags: current.tags.includes(tagName)
        ? current.tags.filter((entry) => entry !== tagName)
        : [...current.tags, tagName],
    }));
  }

  function toggleProjectTag(tagName) {
    setProjectForm((current) => ({
      ...current,
      tags: current.tags.includes(tagName)
        ? current.tags.filter((entry) => entry !== tagName)
        : [...current.tags, tagName],
    }));
  }

  async function saveProjectSettings(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setProjectSaving(true);

    try {
      const { data } = await projectApi.update(id, {
        name: projectForm.name.trim(),
        description: projectForm.description.trim() || null,
        tags: projectForm.tags,
      });
      setProject(data.project);
      setMessage(t('projects.details.settingsSaved'));
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setProjectSaving(false);
    }
  }

  async function addMember(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!memberForm.user?.user_id) {
      setError(t('validation.selectMember'));
      return;
    }

    if (!memberForm.role_in_project.trim()) {
      setError(t('validation.memberRoleRequired'));
      return;
    }

    setMemberSubmitting(true);

    try {
      await projectApi.addMember(id, {
        user_id: memberForm.user.user_id,
        role_in_project: memberForm.role_in_project.trim(),
      });
      setMemberForm({ user: null, role_in_project: '' });
      setMessage(t('projects.details.memberAdded'));

      if (membersOffset === 0) {
        await loadMembers();
      } else {
        setMembersOffset(0);
      }
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setMemberSubmitting(false);
    }
  }

  async function confirmRemoveMember() {
    if (!memberToRemove) {
      return;
    }

    setError('');
    setMessage('');
    setRemovingMemberId(memberToRemove.id);

    try {
      await projectApi.removeMember(id, memberToRemove.id);
      setMessage(t('projects.details.memberRemoved'));
      await loadMembers();
      setMemberToRemove(null);
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setRemovingMemberId(null);
    }
  }

  async function confirmDeleteProject() {
    setError('');
    setMessage('');
    setDeletingProject(true);

    try {
      await projectApi.delete(id);
      navigate('/projects', {
        replace: true,
        state: { message: t('projects.details.projectDeleted') },
      });
    } catch (err) {
      setError(getApiError(err, t));
      setDeleteDialogOpen(false);
    } finally {
      setDeletingProject(false);
    }
  }

  async function createVacancy(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    logger.action('vacancy_create_submit', { project_id: id, title: form.title });

    try {
      await projectApi.createVacancy(id, vacancyFormToPayload(form));
      setForm(vacancyFormFromVacancy(null));
      setMessage(t('projects.details.vacancyCreated'));

      if (vacancyOffset === 0) {
        await loadProjectAndVacancies();
      } else {
        setVacancyOffset(0);
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('vacancy_create_failed', {
        project_id: id,
        title: form.title,
        message: text,
      });
      setError(text);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={project?.name || t('projects.details.fallbackTitle', { id })}
        description={project?.description || t('projects.details.fallbackDescription', { id })}
        actions={<Link className="button secondary" to="/projects">{t('projects.details.back')}</Link>}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {project && (
        <div className="panel dashboard-card project-hero">
          {canManage ? (
            <ProjectCoverUpload
              project={project}
              upload={async (formData) => {
                const { data } = await projectApi.uploadCover(id, formData);
                return data;
              }}
              onSuccess={(data) => {
                setProject(data.project);
                setMessage(t('upload.coverUpdated'));
              }}
            />
          ) : (
            <ProjectCover project={project} />
          )}
        </div>
      )}

      {canManage && project ? (
        <form className="panel form-grid dashboard-card" onSubmit={saveProjectSettings}>
          <h2>{t('projects.details.settingsTitle')}</h2>
          <p className="muted">{t('projects.details.settingsDescription')}</p>
          <Field label={t('projects.new.name')}>
            <input
              value={projectForm.name}
              onChange={(event) => setProjectForm((current) => ({
                ...current,
                name: event.target.value,
              }))}
              required
            />
          </Field>
          <Field label={t('common.description')}>
            <textarea
              value={projectForm.description}
              onChange={(event) => setProjectForm((current) => ({
                ...current,
                description: event.target.value,
              }))}
              rows={3}
            />
          </Field>
          <div>
            <p className="field-label">{t('projects.details.projectTags')}</p>
            <TagChips
              tags={allTags}
              selected={projectForm.tags}
              onToggle={toggleProjectTag}
              allowCustom
            />
          </div>
          <button className="button primary" type="submit" disabled={projectSaving}>
            {projectSaving ? t('common.saving') : t('projects.details.saveSettings')}
          </button>
        </form>
      ) : null}

      {project?.tags?.length ? (
        <div className="tag-chip-list">
          {project.tags.map((tag) => (
            <TagBadge key={tag.name} tag={tag} />
          ))}
        </div>
      ) : null}

      <section className="panel dashboard-card">
        <h2>{t('projects.details.teamTitle')}</h2>
        <p className="muted">
          {canManage
            ? t('projects.details.teamDescription')
            : t('projects.details.teamViewDescription')}
        </p>
        {members.length ? (
          <div className="member-grid">
            {members.map((member) => (
              <ProjectMemberCard
                key={`${member.id}-${member.role_in_project}`}
                member={member}
                canRemove={canManage}
                removing={removingMemberId === member.id}
                onRemove={setMemberToRemove}
              />
            ))}
          </div>
        ) : (
          <p className="muted">{t('common.noData')}</p>
        )}
        <Pagination
          pagination={membersPagination}
          onChange={setMembersOffset}
          disabled={membersLoading}
        />
      </section>

      {canManage && (
        <>
          <form className="panel form-grid dashboard-card" onSubmit={addMember}>
            <h2>{t('projects.details.addMember')}</h2>
            <UserSearchSelect
              label={t('projects.details.teamMember')}
              value={memberForm.user}
              onChange={(selected) => setMemberForm((current) => ({ ...current, user: selected }))}
              hint={t('projects.details.teamSearchHint')}
            />
            <Field label={t('projects.details.roleOnProject')}>
              <input
                value={memberForm.role_in_project}
                onChange={(event) => setMemberForm((current) => ({
                  ...current,
                  role_in_project: event.target.value,
                }))}
                placeholder={t('projects.details.rolePlaceholder')}
                required
              />
            </Field>
            <button className="button secondary" type="submit" disabled={memberSubmitting}>
              {memberSubmitting ? t('common.adding') : t('projects.details.addMember')}
            </button>
          </form>

          <form className="panel form-grid dashboard-card" onSubmit={createVacancy}>
            <h2>{t('projects.details.createVacancy')}</h2>
            <VacancyForm
              form={form}
              allTags={allTags}
              onChange={setForm}
              onToggleTag={toggleVacancyTag}
              idPrefix="create-vacancy"
            />
            <button className="button primary" type="submit" disabled={submitting}>
              {submitting ? t('common.creating') : t('projects.details.createVacancySubmit')}
            </button>
          </form>

          <section className="panel dashboard-card danger-zone">
            <h2>{t('projects.details.dangerZoneTitle')}</h2>
            <p className="muted">{t('projects.details.dangerZoneDescription')}</p>
            <button
              className="button danger"
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              disabled={deletingProject}
            >
              {deletingProject ? t('common.deleting') : t('projects.details.deleteProject')}
            </button>
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        title={t('projects.details.removeMemberTitle')}
        description={memberToRemove ? t('projects.details.removeMemberDescription', {
          name: memberToRemove.user?.name || t('common.unknownUser'),
          role: memberToRemove.role_in_project,
        }) : ''}
        confirmLabel={t('projects.details.removeMember')}
        busy={Boolean(removingMemberId)}
        onConfirm={confirmRemoveMember}
        onCancel={() => {
          if (!removingMemberId) {
            setMemberToRemove(null);
          }
        }}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t('projects.details.deleteProjectTitle')}
        description={t('projects.details.deleteProjectDescription')}
        confirmLabel={t('projects.details.deleteProjectConfirm')}
        busy={deletingProject}
        onConfirm={confirmDeleteProject}
        onCancel={() => {
          if (!deletingProject) {
            setDeleteDialogOpen(false);
          }
        }}
      />

      <ListToolbar
        searchValue={vacancySearch}
        onSearchChange={handleVacancySearchChange}
        sortValue={vacancySort}
        onSortChange={handleVacancySortChange}
        sortOptions={vacancySortOptions}
        searchPlaceholder={t('vacancies.searchPlaceholder')}
      />

      {loading ? (
        <LoadingState>{t('projects.details.loadingVacancies')}</LoadingState>
      ) : vacancies.length ? (
        <div className="grid-list">
          {vacancies.map((vacancy) => (
            <article className="card dashboard-card vacancy-card" key={vacancy.vacancy_id}>
              <div className="card-header">
                <h2>{vacancy.title}</h2>
                <StatusBadge status={vacancy.status} />
              </div>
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
                state={{ vacancy, project }}
              >
                {t('projects.details.openVacancy')}
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title={t('projects.details.emptyVacanciesTitle')}>
          {canManage
            ? t('projects.details.emptyVacanciesManager')
            : t('projects.details.emptyVacanciesGuest')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={vacancyPagination} onChange={setVacancyOffset} />
      ) : null}
    </section>
  );
}

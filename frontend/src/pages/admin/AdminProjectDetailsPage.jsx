import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
import ProjectCover from '../../components/ProjectCover.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { TagBadge } from '../../components/TagChips.jsx';
import UserLink from '../../components/UserLink.jsx';
import { LoadingState, PageHeader } from '../../components/StateBlock.jsx';
import { getApiError } from '../../api/client';
import { adminApi } from '../../api/endpoints';
import { useTranslation } from '../../hooks/useTranslation';
import { compactText, formatDateTime } from '../../utils/data';
import { moderationLabel, moderationTone } from '../../utils/admin';
import { logger } from '../../utils/logger';

export default function AdminProjectDetailsPage() {
  const { id } = useParams();
  const { t, locale } = useTranslation();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProject() {
      setLoading(true);
      setError('');

      try {
        const { data } = await adminApi.project(id);

        if (active) {
          setProject(data.project || null);
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('admin_project_details_load_failed', { project_id: id, message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProject();

    return () => {
      active = false;
    };
  }, [id, t]);

  function openModerationDialog(nextStatus) {
    if (!project) {
      return;
    }

    setError('');
    setMessage('');
    setReason('');
    setDialog({ nextStatus });
  }

  async function confirmModeration() {
    if (!dialog || !project || busy) {
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const payload = {
        moderation_status: dialog.nextStatus,
        ...(dialog.nextStatus === 'HIDDEN' && reason.trim() ? { reason: reason.trim() } : {}),
      };
      const { data } = await adminApi.moderateProject(project.project_id, payload);

      if (data?.project) {
        setProject(data.project);
      }

      setMessage(t(dialog.nextStatus === 'HIDDEN'
        ? 'admin.moderation.projectHidden'
        : 'admin.moderation.projectRestored'));
      setDialog(null);
      setReason('');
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

  if (loading) {
    return <LoadingState>{t('admin.projects.loadingDetails')}</LoadingState>;
  }

  if (error && !project) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.projects.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/projects">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{error}</Alert>
      </section>
    );
  }

  if (!project) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.projects.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/projects">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{t('admin.projects.notFound')}</Alert>
      </section>
    );
  }

  const isHidden = project.moderation_status === 'hidden';

  return (
    <section className="stack">
      <PageHeader
        title={project.name}
        description={t('admin.projects.detailsDescription')}
        actions={<Link className="button secondary" to="/admin/projects">{t('admin.common.back')}</Link>}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      <div className="panel dashboard-card project-hero">
        <ProjectCover project={project} />
        <div className="card-header">
          <div>
            <h2>{project.name}</h2>
            <p className="muted">
              {compactText(project.description, t('common.noDescription'))}
            </p>
          </div>
          <StatusBadge tone={moderationTone(project.moderation_status)}>
            {moderationLabel(project.moderation_status, t)}
          </StatusBadge>
        </div>

        {project.tags?.length ? (
          <div className="tag-chip-list">
            {project.tags.map((tag) => (
              <TagBadge key={tag.slug || tag.name} tag={tag} />
            ))}
          </div>
        ) : null}

        <div className="admin-detail-grid">
          <div>
            <span className="admin-detail-label">{t('admin.projects.owner')}</span>
            {project.owner ? (
              <UserLink user={project.owner} name={project.owner.name} avatarSize="sm" />
            ) : (
              <span>{t('admin.common.notAvailable')}</span>
            )}
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.projects.openVacanciesLabel')}</span>
            <span>{project.open_vacancy_count ?? 0}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.projects.totalVacanciesLabel')}</span>
            <span>{project.vacancies_count ?? 0}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.common.createdLabel')}</span>
            <span>{formatDateTime(project.created_at, locale) || t('common.invalidDate')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.common.updatedLabel')}</span>
            <span>{formatDateTime(project.updated_at, locale) || t('common.invalidDate')}</span>
          </div>
        </div>
      </div>

      <div className="panel dashboard-card stack">
        <h2>{t('admin.projects.moderationPanel')}</h2>
        <div className="meta-list">
          <StatusBadge tone={moderationTone(project.moderation_status)}>
            {moderationLabel(project.moderation_status, t)}
          </StatusBadge>
          {project.moderated_by ? (
            <span>
              {t('admin.moderation.moderatedBy', { name: project.moderated_by.name })}
            </span>
          ) : null}
          {project.moderated_at ? (
            <span>
              {t('admin.moderation.moderatedAt', {
                date: formatDateTime(project.moderated_at, locale) || t('common.invalidDate'),
              })}
            </span>
          ) : null}
        </div>
        {project.moderation_reason ? (
          <p className="muted">
            {t('admin.moderation.hiddenReason', { reason: project.moderation_reason })}
          </p>
        ) : null}
        <div>
          <button
            type="button"
            className={`button ${isHidden ? 'secondary' : 'danger'}`}
            onClick={() => openModerationDialog(isHidden ? 'VISIBLE' : 'HIDDEN')}
          >
            {isHidden ? t('admin.moderation.restore') : t('admin.moderation.hide')}
          </button>
        </div>
      </div>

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

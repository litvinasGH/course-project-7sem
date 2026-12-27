import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Alert from '../../components/Alert.jsx';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Field from '../../components/Field.jsx';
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

export default function AdminVacancyDetailsPage() {
  const { id } = useParams();
  const { t, locale } = useTranslation();
  const [vacancy, setVacancy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [dialog, setDialog] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadVacancy() {
      setLoading(true);
      setError('');

      try {
        const { data } = await adminApi.vacancy(id);

        if (active) {
          setVacancy(data.vacancy || null);
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('admin_vacancy_details_load_failed', { vacancy_id: id, message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadVacancy();

    return () => {
      active = false;
    };
  }, [id, t]);

  function openModerationDialog(nextStatus) {
    if (!vacancy) {
      return;
    }

    setError('');
    setMessage('');
    setReason('');
    setDialog({ nextStatus });
  }

  async function confirmModeration() {
    if (!dialog || !vacancy || busy) {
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
      const { data } = await adminApi.moderateVacancy(vacancy.vacancy_id, payload);

      if (data?.vacancy) {
        setVacancy(data.vacancy);
      }

      setMessage(t(dialog.nextStatus === 'HIDDEN'
        ? 'admin.moderation.vacancyHidden'
        : 'admin.moderation.vacancyRestored'));
      setDialog(null);
      setReason('');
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

  if (loading) {
    return <LoadingState>{t('admin.vacancies.loadingDetails')}</LoadingState>;
  }

  if (error && !vacancy) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.vacancies.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/vacancies">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{error}</Alert>
      </section>
    );
  }

  if (!vacancy) {
    return (
      <section className="stack">
        <PageHeader
          title={t('admin.vacancies.detailsTitle')}
          actions={<Link className="button secondary" to="/admin/vacancies">{t('admin.common.back')}</Link>}
        />
        <Alert type="error">{t('admin.vacancies.notFound')}</Alert>
      </section>
    );
  }

  const isHidden = vacancy.moderation_status === 'hidden';
  const project = vacancy.project || null;
  const projectId = project?.project_id || vacancy.project_id;
  const contacts = vacancy.contacts || {};

  return (
    <section className="stack">
      <PageHeader
        title={vacancy.title}
        description={t('admin.vacancies.detailsDescription')}
        actions={<Link className="button secondary" to="/admin/vacancies">{t('admin.common.back')}</Link>}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      <div className="panel dashboard-card stack">
        <div className="card-header">
          <div>
            <h2>{vacancy.title}</h2>
            {project ? (
              <p className="muted">
                {t('admin.vacancies.project')}:{' '}
                <Link to={`/admin/projects/${projectId}`}>{project.name}</Link>
                {project.owner ? (
                  <>
                    {' · '}
                    <UserLink
                      user={project.owner}
                      name={project.owner.name}
                      avatarSize="sm"
                    />
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <div className="badge-row">
            <StatusBadge status={vacancy.status} />
            <StatusBadge tone={moderationTone(vacancy.moderation_status)}>
              {moderationLabel(vacancy.moderation_status, t)}
            </StatusBadge>
          </div>
        </div>

        {vacancy.tags?.length ? (
          <div className="tag-chip-list">
            {vacancy.tags.map((tag) => (
              <TagBadge key={tag.slug || tag.name} tag={tag} />
            ))}
          </div>
        ) : null}

        <div className="admin-detail-grid">
          <div>
            <span className="admin-detail-label">{t('vacancies.rolePosition')}</span>
            <span>{vacancy.role_position || t('admin.common.notAvailable')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.vacancies.applicationsCountLabel')}</span>
            <span>{vacancy.applications_count ?? 0}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.common.createdLabel')}</span>
            <span>{formatDateTime(vacancy.created_at, locale) || t('common.invalidDate')}</span>
          </div>
          <div>
            <span className="admin-detail-label">{t('admin.common.updatedLabel')}</span>
            <span>{formatDateTime(vacancy.updated_at, locale) || t('common.invalidDate')}</span>
          </div>
        </div>

        <div>
          <span className="admin-detail-label">{t('common.description')}</span>
          <p className="muted">{compactText(vacancy.description, t('common.noDescription'))}</p>
        </div>

        {vacancy.requirements ? (
          <div>
            <span className="admin-detail-label">{t('vacancies.requirements')}</span>
            <p className="muted">{vacancy.requirements}</p>
          </div>
        ) : null}

        <div>
          <span className="admin-detail-label">{t('admin.vacancies.contacts')}</span>
          <div className="meta-list">
            <span>{t('vacancies.contactEmail')}: {contacts.email || t('admin.common.notAvailable')}</span>
            <span>{t('vacancies.contactPhone')}: {contacts.phone || t('admin.common.notAvailable')}</span>
            <span>{t('vacancies.contactTelegram')}: {contacts.telegram || t('admin.common.notAvailable')}</span>
            <span>{t('vacancies.contactOther')}: {contacts.other || t('admin.common.notAvailable')}</span>
          </div>
        </div>
      </div>

      <div className="panel dashboard-card stack">
        <h2>{t('admin.vacancies.moderationPanel')}</h2>
        <div className="meta-list">
          <StatusBadge tone={moderationTone(vacancy.moderation_status)}>
            {moderationLabel(vacancy.moderation_status, t)}
          </StatusBadge>
          {vacancy.moderated_by ? (
            <span>
              {t('admin.moderation.moderatedBy', { name: vacancy.moderated_by.name })}
            </span>
          ) : null}
          {vacancy.moderated_at ? (
            <span>
              {t('admin.moderation.moderatedAt', {
                date: formatDateTime(vacancy.moderated_at, locale) || t('common.invalidDate'),
              })}
            </span>
          ) : null}
        </div>
        {vacancy.moderation_reason ? (
          <p className="muted">
            {t('admin.moderation.hiddenReason', { reason: vacancy.moderation_reason })}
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

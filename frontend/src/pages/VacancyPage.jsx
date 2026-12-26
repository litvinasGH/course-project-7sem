import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import ApplicationHistory from '../components/ApplicationHistory.jsx';
import ContactFields, { contactValuesFromUser, hasContactMethod } from '../components/ContactFields.jsx';
import Field from '../components/Field.jsx';
import UserLink from '../components/UserLink.jsx';
import GitHubLink from '../components/GitHubLink.jsx';
import UserSearchSelect from '../components/UserSearchSelect.jsx';
import InterviewReadOnlyPanel from '../components/InterviewReadOnlyPanel.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import VacancyForm, { vacancyFormFromVacancy, vacancyFormToPayload } from '../components/VacancyForm.jsx';
import { LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { applicationApi, interviewApi, tagApi, vacancyApi } from '../api/endpoints';
import { loadVacancyDetails } from '../api/loaders';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { asArray, compactText, formatDateTime } from '../utils/data';
import { statusLabel } from '../utils/labels';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { isCandidate, isManager, ownsProject } from '../utils/roles';
import { logger } from '../utils/logger';

export default function VacancyPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { user } = useAuth();
  const { t, locale } = useTranslation();
  const [vacancy, setVacancy] = useState(state?.vacancy || null);
  const [project, setProject] = useState(state?.project || state?.vacancy?.project || null);
  const [applications, setApplications] = useState([]);
  const [applicationsPagination, setApplicationsPagination] = useState(() => normalizePagination(null));
  const [applicationsOffset, setApplicationsOffset] = useState(0);
  const [loading, setLoading] = useState(!state?.vacancy);
  const [detailsError, setDetailsError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [assignForms, setAssignForms] = useState({});
  const [decisionForms, setDecisionForms] = useState({});
  const [applyContacts, setApplyContacts] = useState({
    contact_phone: '',
    contact_telegram: '',
    contact_other: '',
  });
  const [allTags, setAllTags] = useState([]);
  const [editForm, setEditForm] = useState(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingVacancy, setDeletingVacancy] = useState(false);

  const canManage = isManager(user) && ownsProject(user, project);
  const needsApplyContacts = isCandidate(user) && !hasContactMethod(user);

  useEffect(() => {
    if (user) {
      setApplyContacts(contactValuesFromUser(user));
    }
  }, [user?.user_id]);

  useEffect(() => {
    tagApi.list()
      .then(({ data }) => setAllTags(asArray(data.tags)))
      .catch((err) => logger.warn('tags_load_failed', { message: getApiError(err, t) }));
  }, [t]);

  useEffect(() => {
    if (vacancy) {
      setEditForm(vacancyFormFromVacancy(vacancy));
    }
  }, [vacancy?.vacancy_id, vacancy?.updated_at]);

  function getApplicationInterviews(application) {
    if (application.interviews?.length) {
      return application.interviews;
    }

    return application.interview ? [application.interview] : [];
  }

  function canAssignInterview(application) {
    if (application.active_interview) {
      return false;
    }

    return ['submitted', 'under_review', 'additional_interview_required'].includes(application.status);
  }

  function canMakeDecision(application) {
    if (['accepted', 'rejected'].includes(application.status)) {
      return false;
    }

    if (application.active_interview) {
      return false;
    }

    const interviews = getApplicationInterviews(application);
    const latestFinalized = [...interviews].reverse().find((item) => item.status === 'completed');
    return Boolean(latestFinalized?.result);
  }

  useEffect(() => {
    let active = true;

    async function loadDetails() {
      setLoading(true);
      setDetailsError('');

      try {
        const data = state?.vacancy
          ? { vacancy: state.vacancy, project: state.project || state.vacancy.project }
          : await loadVacancyDetails(id);

        if (!active) {
          return;
        }

        setVacancy(data.vacancy);
        setProject(data.project);

        if (!data.vacancy) {
          setDetailsError(t('vacancy.notFound'));
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('vacancy_details_load_failed', { vacancy_id: id, message: text });

        if (active) {
          setDetailsError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDetails();

    return () => {
      active = false;
    };
  }, [id, state, user?.user_id, user?.role, t]);

  async function loadApplications() {
    if (!canManage) {
      return;
    }

    try {
      const { data } = await vacancyApi.applications(id, {
        limit: DEFAULT_PAGE_LIMIT,
        offset: applicationsOffset,
      });
      setApplications(asArray(data.applications));
      setApplicationsPagination(normalizePagination(data.pagination));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('vacancy_applications_load_failed', { vacancy_id: id, message: text });
      setError(text);
    }
  }

  useEffect(() => {
    if (canManage) {
      loadApplications();
    }
  }, [id, canManage, applicationsOffset, t]);

  async function runAction(actionName, successMessage, action) {
    setError('');
    setMessage('');
    setBusyAction(actionName);

    try {
      await action();
      setMessage(successMessage);
      logger.action(`${actionName}_success`, { vacancy_id: id });

      if (canManage) {
        await loadApplications();
      }
    } catch (err) {
      const text = getApiError(err, t);
      logger.error(`${actionName}_failed`, { vacancy_id: id, message: text });
      setError(text);
    } finally {
      setBusyAction('');
    }
  }

  function apply() {
    const payload = needsApplyContacts
      ? {
          contact_phone: applyContacts.contact_phone.trim() || null,
          contact_telegram: applyContacts.contact_telegram.trim() || null,
          contact_other: applyContacts.contact_other.trim() || null,
        }
      : {};

    if (needsApplyContacts && !hasContactMethod({ ...user, ...payload, email: user.email })) {
      setError(t('vacancy.contactRequired'));
      return undefined;
    }

    return runAction('vacancy_apply', t('vacancy.applicationSubmitted'), () => vacancyApi.apply(id, payload));
  }

  function assignInterview(applicationId) {
    const interviewer = assignForms[applicationId];

    if (!interviewer?.user_id) {
      setError(t('validation.selectInterviewer'));
      return undefined;
    }

    return runAction(`interview_assign_${applicationId}`, t('vacancy.interviewerAssigned'), async () => {
      await applicationApi.assignInterview(applicationId, interviewer);
      setAssignForms((current) => ({ ...current, [applicationId]: null }));
    });
  }

  function makeDecision(applicationId) {
    const form = decisionForms[applicationId] || { status: 'accepted', comment: '' };

    const successMessage = form.status === 'additional_interview'
      ? t('vacancy.additionalInterviewRequested')
      : t('vacancy.decisionSaved');

    return runAction(`application_decision_${applicationId}`, successMessage, () => (
      applicationApi.decide(applicationId, {
        status: form.status,
        comment: form.comment,
      })
    ));
  }

  function cancelInterview(interviewId) {
    return runAction(`interview_cancel_${interviewId}`, t('vacancy.interviewCanceled'), () => (
      interviewApi.cancel(interviewId)
    ));
  }

  const canApply = vacancy?.status === 'open';
  const isReadOnlyForCandidate = vacancy && vacancy.status !== 'open';

  async function saveVacancyEdits(event) {
    event.preventDefault();
    if (!editForm) return;

    setEditSubmitting(true);
    setError('');

    try {
      const { data } = await vacancyApi.update(id, vacancyFormToPayload(editForm));
      setVacancy(data.vacancy);
      setMessage(t('vacancy.updated'));
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setEditSubmitting(false);
    }
  }

  async function confirmDeleteVacancy() {
    setDeletingVacancy(true);
    setError('');

    try {
      await vacancyApi.delete(id);
      navigate(`/projects/${project?.project_id || vacancy?.project_id}`, {
        replace: true,
        state: { message: t('vacancy.deleted') },
      });
    } catch (err) {
      setError(getApiError(err, t));
      setDeleteDialogOpen(false);
    } finally {
      setDeletingVacancy(false);
    }
  }

  function toggleEditTag(tagName) {
    setEditForm((current) => ({
      ...current,
      tags: current.tags.includes(tagName)
        ? current.tags.filter((entry) => entry !== tagName)
        : [...current.tags, tagName],
    }));
  }

  return (
    <section className="stack">
      <PageHeader
        title={vacancy?.title || t('vacancy.fallbackTitle', { id })}
        description={project?.name || t('vacancy.fallbackDescription', { id })}
        actions={vacancy?.status && <StatusBadge status={vacancy.status} />}
      />

      <Alert type="error">{detailsError}</Alert>
      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading ? (
        <LoadingState>{t('vacancy.loading')}</LoadingState>
      ) : (
        <div className="panel dashboard-card">
          <h2>{t('vacancy.details')}</h2>
          <p className="muted">{compactText(vacancy?.description, t('common.noDescriptionAvailable'))}</p>
          {vacancy?.role_position ? (
            <p className="muted">{t('vacancy.rolePositionLine', { role: vacancy.role_position })}</p>
          ) : null}
          {vacancy?.requirements ? (
            <div>
              <h3>{t('vacancy.requirements')}</h3>
              <p className="muted">{vacancy.requirements}</p>
            </div>
          ) : null}
          <div className="meta-list">
            <span>{t('vacancy.vacancyId', { id })}</span>
            {project?.project_id && <span>{t('vacancy.projectId', { id: project.project_id })}</span>}
            {vacancy?.created_at && (
              <span>
                {t('vacancy.created', {
                  date: formatDateTime(vacancy.created_at, locale) || t('common.invalidDate'),
                })}
              </span>
            )}
          </div>
        </div>
      )}

      {canManage && editForm && !loading ? (
        <form className="panel form-grid dashboard-card" onSubmit={saveVacancyEdits}>
          <h2>{t('vacancy.editTitle')}</h2>
          <VacancyForm
            form={editForm}
            allTags={allTags}
            onChange={setEditForm}
            onToggleTag={toggleEditTag}
            idPrefix="edit-vacancy"
          />
          <button className="button primary" type="submit" disabled={editSubmitting}>
            {editSubmitting ? t('common.saving') : t('vacancy.saveChanges')}
          </button>
          <button
            className="button danger"
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            disabled={deletingVacancy}
          >
            {t('vacancy.deleteVacancy')}
          </button>
        </form>
      ) : null}

      {isCandidate(user) && (
        <div className="panel dashboard-card action-panel form-grid">
          <h2>{t('vacancy.applyTitle')}</h2>
          {needsApplyContacts ? (
            <>
              <h3>{t('vacancy.applyContactsTitle')}</h3>
              <ContactFields
                values={applyContacts}
                onChange={(name, value) => setApplyContacts((current) => ({ ...current, [name]: value }))}
                requiredHint
              />
            </>
          ) : null}
          <button
            className="button primary"
            type="button"
            onClick={apply}
            disabled={!canApply || busyAction === 'vacancy_apply'}
          >
            {busyAction === 'vacancy_apply' ? t('common.applying') : t('vacancy.apply')}
          </button>
          {!canApply && (
            <p className="muted">
              {isReadOnlyForCandidate ? t('vacancy.applyReadOnly') : t('vacancy.applyClosed')}
            </p>
          )}
          <Link className="button secondary" to="/applications">{t('vacancy.myApplications')}</Link>
        </div>
      )}

      {canManage && (
        <div className="panel dashboard-card">
          <h2>{t('vacancy.applicationsTitle')}</h2>
          {applications.length ? (
            <div className="table-list">
              {applications.map((application) => {
                const interviews = getApplicationInterviews(application);
                const activeInterview = application.active_interview || application.interview;
                const selectedInterviewer = assignForms[application.application_id] || null;
                const decisionValue = decisionForms[application.application_id] || {
                  status: 'accepted',
                  comment: '',
                };
                const showAssign = canAssignInterview(application);
                const showDecision = canMakeDecision(application);

                return (
                  <article className="table-row" key={application.application_id}>
                    <div className="person-row">
                      <UserLink
                        user={application.candidate}
                        name={application.candidate?.name}
                      />
                      <div>
                      <p className="muted person-row-meta">
                        <StatusBadge status={application.status} />
                        {application.interview_rounds > 1 ? (
                          <>
                            {' · '}
                            {t('interviews.roundLabel', { round: application.interview_rounds })}
                          </>
                        ) : null}
                        {application.candidate?.github_username ? (
                          <>
                            {' · '}
                            <GitHubLink username={application.candidate.github_username} />
                          </>
                        ) : null}
                      </p>
                      <p className="muted manager-only-email">
                        {application.candidate?.email || t('common.noEmail')}
                      </p>
                      {interviews.length ? (
                        <div className="stack compact-stack">
                          <strong>{t('vacancy.interviewHistoryTitle')}</strong>
                          {interviews.map((interview) => (
                            interview.status === 'completed' || interview.status === 'awaiting_evaluation' ? (
                              <InterviewReadOnlyPanel
                                key={interview.interview_id}
                                interview={interview}
                                locale={locale}
                              />
                            ) : (
                              <p className="meta" key={interview.interview_id}>
                                {t('vacancy.interviewLine', {
                                  round: interview.round_number || 1,
                                  id: interview.interview_id,
                                  status: statusLabel(interview.status, t),
                                  date: interview.date
                                    ? ` · ${formatDateTime(interview.date, locale)}`
                                    : '',
                                })}
                              </p>
                            )
                          ))}
                        </div>
                      ) : null}
                      <ApplicationHistory history={application.history} locale={locale} />
                      </div>
                    </div>

                    <div className="stack compact-stack">
                      {showAssign && (
                        <div className="inline-form">
                          <UserSearchSelect
                            label={interviews.length
                              ? t('vacancy.assignNextRound')
                              : t('vacancy.assignInterviewer')}
                            roleFilter="interviewer"
                            value={selectedInterviewer}
                            onChange={(selected) => setAssignForms((current) => ({
                              ...current,
                              [application.application_id]: selected,
                            }))}
                            hint={t('vacancy.assignInterviewerHint')}
                          />
                          <button
                            className="button secondary"
                            type="button"
                            onClick={() => assignInterview(application.application_id)}
                            disabled={busyAction === `interview_assign_${application.application_id}`}
                          >
                            {interviews.length
                              ? t('vacancy.assignNextRound')
                              : t('vacancy.assignInterviewerSubmit')}
                          </button>
                        </div>
                      )}

                      {activeInterview
                        && activeInterview.status !== 'canceled'
                        && activeInterview.status !== 'completed'
                        && activeInterview.status !== 'awaiting_evaluation' && (
                        <button
                          className="button danger"
                          type="button"
                          onClick={() => cancelInterview(activeInterview.interview_id)}
                          disabled={busyAction === `interview_cancel_${activeInterview.interview_id}`}
                        >
                          {t('vacancy.cancelInterview')}
                        </button>
                      )}

                      {showDecision && (
                        <div className="inline-form">
                          <Field label={t('common.decision')}>
                            <select
                              value={decisionValue.status}
                              onChange={(event) => setDecisionForms((current) => ({
                                ...current,
                                [application.application_id]: {
                                  ...decisionValue,
                                  status: event.target.value,
                                },
                              }))}
                            >
                              <option value="accepted">{t('vacancy.accept')}</option>
                              <option value="rejected">{t('vacancy.reject')}</option>
                              <option value="additional_interview">
                                {t('vacancy.requestAdditionalInterview')}
                              </option>
                            </select>
                          </Field>
                          <Field label={t('common.comment')}>
                            <textarea
                              rows={2}
                              value={decisionValue.comment}
                              onChange={(event) => setDecisionForms((current) => ({
                                ...current,
                                [application.application_id]: {
                                  ...decisionValue,
                                  comment: event.target.value,
                                },
                              }))}
                            />
                          </Field>
                          <button
                            className="button primary"
                            type="button"
                            onClick={() => makeDecision(application.application_id)}
                            disabled={busyAction === `application_decision_${application.application_id}`}
                          >
                            {t('vacancy.saveDecision')}
                          </button>
                        </div>
                      )}

                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="muted">{t('vacancy.noApplications')}</p>
          )}
          <Pagination
            pagination={applicationsPagination}
            onChange={setApplicationsOffset}
            disabled={Boolean(busyAction)}
          />
        </div>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title={t('vacancy.deleteTitle')}
        description={t('vacancy.deleteDescription')}
        confirmLabel={t('vacancy.deleteVacancy')}
        busy={deletingVacancy}
        onConfirm={confirmDeleteVacancy}
        onCancel={() => {
          if (!deletingVacancy) {
            setDeleteDialogOpen(false);
          }
        }}
      />
    </section>
  );
}

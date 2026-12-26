import { useEffect, useState } from 'react';
import Alert from '../components/Alert.jsx';
import ApplicationHistory from '../components/ApplicationHistory.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import InterviewContacts from '../components/InterviewContacts.jsx';
import InterviewReadOnlyPanel from '../components/InterviewReadOnlyPanel.jsx';
import Pagination from '../components/Pagination.jsx';
import ProjectCover from '../components/ProjectCover.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { applicationApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { asArray, formatDateTime } from '../utils/data';
import { statusLabel } from '../utils/labels';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { logger } from '../utils/logger';

function getApplicationInterviews(application) {
  if (application.interviews?.length) {
    return application.interviews;
  }

  if (application.active_interview) {
    return [application.active_interview];
  }

  return application.interview ? [application.interview] : [];
}

export default function ApplicationsPage() {
  const { t, locale } = useTranslation();
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [results, setResults] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingResultId, setLoadingResultId] = useState(null);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  async function loadApplications() {
    setLoading(true);
    setError('');

    try {
      const { data } = await applicationApi.mine({
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      });
      setApplications(asArray(data.applications));
      setPagination(normalizePagination(data.pagination));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('my_applications_load_failed', { message: text });
      setError(text);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadApplications();
  }, [offset]);

  async function loadResult(applicationId) {
    setLoadingResultId(applicationId);

    try {
      const { data } = await applicationApi.result(applicationId);
      setResults((current) => ({ ...current, [applicationId]: data.result }));
      logger.action('application_result_loaded', { application_id: applicationId });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('application_result_load_failed', {
        application_id: applicationId,
        message: text,
      });
      setResults((current) => ({
        ...current,
        [applicationId]: { error: text },
      }));
    } finally {
      setLoadingResultId(null);
    }
  }

  async function withdrawApplication() {
    if (!withdrawTarget) {
      return;
    }

    setWithdrawing(true);
    setError('');

    try {
      const { data } = await applicationApi.withdraw(withdrawTarget.application_id);
      setApplications((current) => current.map((application) => (
        application.application_id === data.application.application_id
          ? data.application
          : application
      )));
      setWithdrawTarget(null);
      logger.action('application_withdrawn', {
        application_id: data.application.application_id,
      });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('application_withdraw_failed', {
        application_id: withdrawTarget.application_id,
        message: text,
      });
      setError(text);
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('applications.title')}
        description={t('applications.description')}
      />

      <Alert type="error">{error}</Alert>

      {loading ? (
        <LoadingState>{t('applications.loading')}</LoadingState>
      ) : applications.length ? (
        <div className="stack">
          {applications.map((application) => {
            const result = results[application.application_id];
            const interviews = getApplicationInterviews(application);

            return (
              <article className="card wide-card application-card" key={application.application_id}>
                {application.vacancy?.project && (
                  <ProjectCover project={application.vacancy.project} compact />
                )}
                <div className="card-header">
                  <div>
                    <h2>
                      {application.vacancy?.title || t('applications.fallbackVacancy', {
                        id: application.vacancy_id,
                      })}
                    </h2>
                    <p className="muted">
                      {application.vacancy?.project?.name || t('common.projectUnavailable')}
                    </p>
                  </div>
                  <StatusBadge status={application.status} />
                </div>

                <div className="meta-list">
                  <span>{t('applications.applicationId', { id: application.application_id })}</span>
                  <span>
                    {t('applications.created', {
                      date: formatDateTime(application.created_at, locale) || t('common.invalidDate'),
                    })}
                  </span>
                  {interviews.map((interview) => (
                    <span key={interview.interview_id}>
                      {t('vacancy.interviewLine', {
                        round: interview.round_number || 1,
                        id: interview.interview_id,
                        status: statusLabel(interview.status, t),
                        date: interview.date
                          ? ` · ${formatDateTime(interview.date, locale)}`
                          : '',
                      })}
                    </span>
                  ))}
                  {application.decision_at && (
                    <span>
                      {t('applications.decisionAt', {
                        date: formatDateTime(application.decision_at, locale) || t('common.invalidDate'),
                      })}
                    </span>
                  )}
                </div>

                {application.decision_comment && (
                  <p className="muted">
                    {t('applications.decisionComment', { text: application.decision_comment })}
                  </p>
                )}

                {interviews.length ? (
                  <div className="stack compact-stack">
                    <h3>{t('applications.interviewsTitle')}</h3>
                    {interviews.map((interview) => {
                      if (interview.status === 'completed' || interview.status === 'awaiting_evaluation') {
                        return (
                          <InterviewReadOnlyPanel
                            key={interview.interview_id}
                            interview={interview}
                            locale={locale}
                          />
                        );
                      }

                      if (interview.status === 'canceled') {
                        return null;
                      }

                      return (
                        <div className="subpanel" key={interview.interview_id}>
                          <p className="muted">
                            {t('vacancy.interviewLine', {
                              round: interview.round_number || 1,
                              id: interview.interview_id,
                              status: statusLabel(interview.status, t),
                              date: interview.date
                                ? ` · ${formatDateTime(interview.date, locale)}`
                                : '',
                            })}
                          </p>
                          <InterviewContacts
                            hideCandidate
                            interviewerContacts={interview.interviewer_contacts}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <ApplicationHistory history={application.history} locale={locale} />

                <button
                  className="button secondary"
                  type="button"
                  onClick={() => loadResult(application.application_id)}
                  disabled={loadingResultId === application.application_id}
                >
                  {loadingResultId === application.application_id
                    ? t('common.loading')
                    : t('applications.loadResult')}
                </button>

                {result?.error && <Alert type="error">{result.error}</Alert>}
                {result && !result.error && (
                  <div className="result-box">
                    <strong>{t('vacancy.scoreLine', { score: result.score })}</strong>
                    <span>
                      {t('vacancy.recommendationLine', {
                        value: statusLabel(result.recommendation, t),
                      })}
                    </span>
                    <p>{result.comment || t('common.noComment')}</p>
                  </div>
                )}

                {!['accepted', 'rejected', 'withdrawn'].includes(application.status) ? (
                  <button
                    className="button danger"
                    type="button"
                    disabled={withdrawing}
                    onClick={() => setWithdrawTarget(application)}
                  >
                    {t('applications.withdraw')}
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('applications.emptyTitle')}>
          {t('applications.emptyDescription')}
        </EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        title={t('applications.withdrawTitle')}
        description={t('applications.withdrawDescription')}
        confirmLabel={t('applications.withdraw')}
        busy={withdrawing}
        onConfirm={withdrawApplication}
        onCancel={() => {
          if (!withdrawing) {
            setWithdrawTarget(null);
          }
        }}
      />
    </section>
  );
}

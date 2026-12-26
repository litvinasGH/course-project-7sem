import { useEffect, useState } from 'react';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import InterviewContacts from '../components/InterviewContacts.jsx';
import InterviewReadOnlyPanel from '../components/InterviewReadOnlyPanel.jsx';
import Pagination from '../components/Pagination.jsx';
import UserLink from '../components/UserLink.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, LoadingState, PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { interviewApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { asArray, formatDateTime, toDateTimeLocalValue } from '../utils/data';
import { statusLabel } from '../utils/labels';
import { DEFAULT_PAGE_LIMIT, normalizePagination } from '../utils/pagination';
import { logger } from '../utils/logger';

const RECOMMENDATION_VALUES = [
  'recommended',
  'not_recommended',
  'reserve',
  'additional_interview',
];

function defaultForm(interview) {
  return {
    date: toDateTimeLocalValue(interview?.date),
    score: interview?.result?.score !== undefined ? String(interview.result.score) : '',
    comment: interview?.result?.comment || '',
    recommendation: interview?.result?.recommendation || 'recommended',
  };
}

export default function InterviewsPage() {
  const { t, locale } = useTranslation();
  const [interviews, setInterviews] = useState([]);
  const [pagination, setPagination] = useState(() => normalizePagination(null));
  const [offset, setOffset] = useState(0);
  const [forms, setForms] = useState({});
  const [results, setResults] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');

  async function loadInterviews() {
    setLoading(true);
    setError('');

    try {
      const { data } = await interviewApi.assigned({
        limit: DEFAULT_PAGE_LIMIT,
        offset,
      });
      const items = asArray(data.interviews);
      setInterviews(items);
      setPagination(normalizePagination(data.pagination));
      setForms(Object.fromEntries(items.map((interview) => [interview.interview_id, defaultForm(interview)])));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('assigned_interviews_load_failed', { message: text });
      setError(text);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInterviews();
  }, [offset]);

  function formFor(interview) {
    return forms[interview.interview_id] || defaultForm(interview);
  }

  function updateForm(interview, field, value) {
    setForms((current) => ({
      ...current,
      [interview.interview_id]: {
        ...(current[interview.interview_id] || defaultForm(interview)),
        [field]: value,
      },
    }));
  }

  async function runAction(key, success, action) {
    setError('');
    setMessage('');
    setBusyKey(key);

    try {
      await action();
      setMessage(success);
      logger.action(`${key}_success`);
      await loadInterviews();
    } catch (err) {
      const text = getApiError(err, t);
      logger.error(`${key}_failed`, { message: text });
      setError(text);
    } finally {
      setBusyKey('');
    }
  }

  function schedule(interview) {
    const form = formFor(interview);

    if (!form.date) {
      setError(t('validation.interviewDateRequired'));
      return undefined;
    }

    return runAction(`interview_${interview.interview_id}_schedule`, t('interviews.scheduled'), () => (
      interviewApi.schedule(interview.interview_id, new Date(form.date).toISOString())
    ));
  }

  function complete(interview) {
    return runAction(`interview_${interview.interview_id}_complete`, t('interviews.conducted'), () => (
      interviewApi.complete(interview.interview_id)
    ));
  }

  function cancel(interview) {
    return runAction(`interview_${interview.interview_id}_cancel`, t('interviews.canceled'), () => (
      interviewApi.cancel(interview.interview_id)
    ));
  }

  function saveResult(interview) {
    const form = formFor(interview);
    const payload = {
      score: Number(form.score),
      comment: form.comment,
      recommendation: form.recommendation,
    };

    return runAction(`interview_${interview.interview_id}_result_save`, t('interviews.resultSaved'), async () => {
      try {
        const { data } = await interviewApi.createResult(interview.interview_id, payload);
        setResults((current) => ({ ...current, [interview.interview_id]: data.result }));
      } catch (err) {
        if (err.response?.status !== 409) {
          throw err;
        }

        const { data } = await interviewApi.updateResult(interview.interview_id, payload);
        setResults((current) => ({ ...current, [interview.interview_id]: data.result }));
      }
    });
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('interviews.title')}
        description={t('interviews.description')}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading ? (
        <LoadingState>{t('interviews.loading')}</LoadingState>
      ) : interviews.length ? (
        <div className="stack">
          {interviews.map((interview) => {
            const form = formFor(interview);
            const result = results[interview.interview_id];
            const isBusy = busyKey.startsWith(`interview_${interview.interview_id}_`);
            const isFinalized = interview.status === 'completed';
            const isEvaluationPending = interview.status === 'awaiting_evaluation';
            const canManageSchedule = interview.status === 'assigned' || interview.status === 'scheduled';
            const candidateName = interview.application?.candidate?.name
              || interview.application?.user?.name
              || t('common.unknown');
            const candidate = interview.application?.candidate || interview.application?.user;

            return (
              <article className="card wide-card" key={interview.interview_id}>
                <div className="card-header">
                  <div className="person-row">
                    <UserLink user={candidate} name={candidateName} showAvatar />
                    <div>
                      <h2>
                        {t('interviews.cardTitle', {
                          round: interview.round_number || 1,
                          id: interview.interview_id,
                        })}
                      </h2>
                      <p className="muted">
                        {t('interviews.applicationLine', {
                          id: interview.application_id,
                          title: interview.application?.vacancy?.title
                            ? ` / ${interview.application.vacancy.title}`
                            : '',
                        })}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={interview.status} />
                </div>

                <div className="meta-list">
                  <span>
                    {t('interviews.date', {
                      date: formatDateTime(interview.date, locale) || t('common.notScheduled'),
                    })}
                  </span>
                  <span>{t('interviews.project', { name: interview.application?.vacancy?.project?.name || t('common.unknown') })}</span>
                </div>

                {isFinalized ? (
                  <InterviewReadOnlyPanel
                    interview={interview}
                    result={result || interview.result}
                    locale={locale}
                  />
                ) : (
                  <>
                    <InterviewContacts
                      candidateContacts={interview.candidate_contacts}
                      interviewerContacts={interview.interviewer_contacts}
                    />

                    <div className={canManageSchedule && isEvaluationPending ? 'split-grid' : 'stack'}>
                      {canManageSchedule ? (
                        <div className="subpanel">
                          <h3>{t('interviews.scheduleTitle')}</h3>
                          <Field label={t('interviews.dateTime')}>
                            <input
                              type="datetime-local"
                              value={form.date}
                              onChange={(event) => updateForm(interview, 'date', event.target.value)}
                            />
                          </Field>
                          <div className="button-row">
                            <button className="button secondary" type="button" onClick={() => schedule(interview)} disabled={isBusy}>
                              {t('interviews.scheduleSubmit')}
                            </button>
                            {interview.status === 'scheduled' ? (
                              <button className="button primary" type="button" onClick={() => complete(interview)} disabled={isBusy}>
                                {t('interviews.complete')}
                              </button>
                            ) : null}
                            <button className="button danger" type="button" onClick={() => cancel(interview)} disabled={isBusy}>
                              {t('interviews.cancel')}
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {isEvaluationPending ? (
                        <div className="subpanel">
                          <h3>{t('interviews.evaluation')}</h3>
                          <p className="muted">{t('interviews.evaluationPendingHint')}</p>
                          <Field label={t('common.score')}>
                            <input
                              type="number"
                              min="0"
                              max="10"
                              value={form.score}
                              onChange={(event) => updateForm(interview, 'score', event.target.value)}
                            />
                          </Field>
                          <Field label={t('common.recommendation')}>
                            <select
                              value={form.recommendation}
                              onChange={(event) => updateForm(interview, 'recommendation', event.target.value)}
                            >
                              {RECOMMENDATION_VALUES.map((value) => (
                                <option key={value} value={value}>{statusLabel(value, t)}</option>
                              ))}
                            </select>
                          </Field>
                          <Field label={t('common.comment')}>
                            <textarea
                              rows={3}
                              value={form.comment}
                              onChange={(event) => updateForm(interview, 'comment', event.target.value)}
                            />
                          </Field>
                          <button className="button primary" type="button" onClick={() => saveResult(interview)} disabled={isBusy}>
                            {t('interviews.saveResult')}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title={t('interviews.emptyTitle')}>{t('interviews.emptyDescription')}</EmptyState>
      )}

      {!loading ? (
        <Pagination pagination={pagination} onChange={setOffset} />
      ) : null}
    </section>
  );
}

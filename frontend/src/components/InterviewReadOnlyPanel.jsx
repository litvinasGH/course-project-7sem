import InterviewContacts from './InterviewContacts.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { statusLabel } from '../utils/labels';
import { formatDateTime } from '../utils/data';

export default function InterviewReadOnlyPanel({
  interview,
  result,
  locale,
  showContacts = true,
}) {
  const { t } = useTranslation();
  const displayResult = result || interview?.result;

  if (!interview) {
    return null;
  }

  return (
    <div className="subpanel interview-readonly">
      <h3>
        {t('interviews.roundLabel', { round: interview.round_number || 1 })}
        {' · '}
        <span className="muted">{statusLabel(interview.status, t)}</span>
      </h3>
      {interview.date ? (
        <p className="muted">
          {t('interviews.date', {
            date: formatDateTime(interview.date, locale) || t('common.invalidDate'),
          })}
        </p>
      ) : null}

      {showContacts ? (
        <InterviewContacts
          candidateContacts={interview.candidate_contacts}
          interviewerContacts={interview.interviewer_contacts}
        />
      ) : null}

      {displayResult ? (
        <div className="result-box">
          <strong>{t('vacancy.scoreLine', { score: displayResult.score })}</strong>
          <span>
            {t('vacancy.recommendationLine', {
              value: statusLabel(displayResult.recommendation, t),
            })}
          </span>
          <p>{displayResult.comment || t('common.noComment')}</p>
        </div>
      ) : (
        <p className="muted">{t('interviews.resultPending')}</p>
      )}
    </div>
  );
}

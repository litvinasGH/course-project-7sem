const ACTIVE_INTERVIEW_STATUSES = new Set(['ASSIGNED', 'SCHEDULED']);
const INTERVIEW_EVALUATION_PENDING_STATUS = 'AWAITING_EVALUATION';
const INTERVIEW_FINALIZED_STATUS = 'COMPLETED';
const INTERVIEW_CONDUCTED_STATUSES = new Set([
  INTERVIEW_EVALUATION_PENDING_STATUS,
  INTERVIEW_FINALIZED_STATUS,
]);

function isInterviewFinalized(status) {
  return status === INTERVIEW_FINALIZED_STATUS;
}

function isInterviewEvaluationPending(status) {
  return status === INTERVIEW_EVALUATION_PENDING_STATUS;
}

function hasInterviewBeenConducted(status) {
  return INTERVIEW_CONDUCTED_STATUSES.has(status);
}

function sortInterviews(interviews) {
  return [...(interviews || [])].sort((left, right) => {
    if (left.round_number !== right.round_number) {
      return left.round_number - right.round_number;
    }

    return left.interview_id - right.interview_id;
  });
}

function getActiveInterview(interviews) {
  return sortInterviews(interviews).find((interview) => ACTIVE_INTERVIEW_STATUSES.has(interview.status));
}

function getLatestInterview(interviews) {
  const sorted = sortInterviews(interviews);
  return sorted[sorted.length - 1] || null;
}

function getLatestCompletedInterview(interviews) {
  const sorted = sortInterviews(interviews);
  return [...sorted].reverse().find((interview) => isInterviewFinalized(interview.status)) || null;
}

function getNextRoundNumber(interviews) {
  const sorted = sortInterviews(interviews);

  if (!sorted.length) {
    return 1;
  }

  return Math.max(...sorted.map((interview) => interview.round_number)) + 1;
}

function canAssignInterview(application) {
  if (['ACCEPTED', 'REJECTED', 'WITHDRAWN'].includes(application.status)) {
    return false;
  }

  if (getActiveInterview(application.interviews)) {
    return false;
  }

  return ['SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_INTERVIEW_REQUIRED'].includes(application.status);
}

module.exports = {
  ACTIVE_INTERVIEW_STATUSES,
  INTERVIEW_EVALUATION_PENDING_STATUS,
  INTERVIEW_FINALIZED_STATUS,
  INTERVIEW_CONDUCTED_STATUSES,
  isInterviewFinalized,
  isInterviewEvaluationPending,
  hasInterviewBeenConducted,
  sortInterviews,
  getActiveInterview,
  getLatestInterview,
  getLatestCompletedInterview,
  getNextRoundNumber,
  canAssignInterview,
};

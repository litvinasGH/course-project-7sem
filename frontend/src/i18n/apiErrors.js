const API_ERROR_KEYS = {
  'Authentication is required': 'api.authenticationRequired',
  'Authentication token is required': 'api.authenticationRequired',
  'Invalid or expired token': 'api.invalidToken',
  'Invalid email or password': 'api.invalidCredentials',
  'This account uses GitHub sign-in': 'api.socialSignInRequired',
  'This account uses social sign-in': 'api.socialSignInRequired',
  'Google authorization failed': 'api.googleAuthorizationFailed',
  'Google sign-in failed': 'api.googleSignInFailed',
  'Google OAuth is not configured': 'api.googleOAuthNotConfigured',
  'Google account email is not verified': 'api.googleEmailNotVerified',
  'Google account has no email address': 'api.googleEmailRequired',
  'Failed to load Google profile': 'api.googleProfileFailed',
  'bio is too long': 'api.bioTooLong',
  'github username is invalid': 'api.githubUsernameInvalid',
  'Email is already linked to another sign-in method': 'api.emailLinkedElsewhere',
  'GitHub account has no verified public email': 'api.githubEmailRequired',
  'GitHub OAuth is not configured': 'api.githubOAuthNotConfigured',
  'GitHub authorization failed': 'api.githubAuthorizationFailed',
  'GitHub sign-in failed': 'api.githubSignInFailed',
  'Current password is not required for GitHub accounts': 'api.githubPasswordNotRequired',
  'Role cannot be changed from profile settings': 'api.roleChangeForbidden',
  'Onboarding is already completed': 'api.onboardingAlreadyCompleted',
  'Onboarding is only available for GitHub accounts': 'api.onboardingGithubOnly',
  'Current password is not required for social sign-in accounts': 'api.socialPasswordNotRequired',
  'Email is already registered': 'api.emailAlreadyRegistered',
  'Email address is not verified': 'api.emailNotVerified',
  'Email is already verified': 'api.emailAlreadyVerified',
  'Invalid or expired token': 'api.invalidOrExpiredToken',
  'Token has already been used': 'api.tokenAlreadyUsed',
  'Current password is incorrect': 'api.currentPasswordIncorrect',
  'Forbidden': 'api.forbidden',
  'Validation failed': 'api.validationFailed',
  'Route not found': 'api.routeNotFound',
  'Invalid JSON body': 'api.invalidJsonBody',
  'Unique constraint violation': 'api.uniqueConstraintViolation',
  'Resource not found': 'api.resourceNotFound',
  'Internal server error': 'api.internalServerError',
  'User not found': 'api.userNotFound',
  'Project not found': 'api.projectNotFound',
  'Vacancy not found': 'api.vacancyNotFound',
  'Application not found': 'api.applicationNotFound',
  'Interview not found': 'api.interviewNotFound',
  'Interview result not found': 'api.interviewResultNotFound',
  'Project member not found': 'api.projectMemberNotFound',
  'User already has a project role': 'api.memberHasProjectRole',
  'Cannot remove the project owner from the team': 'api.cannotRemoveProjectOwner',
  'Email address is not verified': 'api.emailNotVerified',
  'Email is already verified': 'api.emailAlreadyVerified',
  'Invalid or expired token': 'api.invalidOrExpiredToken',
  'Token has already been used': 'api.tokenAlreadyUsed',
  'Interviewer not found': 'api.interviewerNotFound',
  'You do not have access to this project': 'api.projectAccessDenied',
  'Interviewers can only access assigned interviews': 'api.interviewerCatalogDenied',
  'Cannot apply to a non-open vacancy': 'api.vacancyNotOpen',
  'At least one contact method is required to apply': 'api.contactRequiredForApply',
  'Cannot assign a new interview round for this application': 'api.cannotAssignInterviewRound',
  'Finish or cancel the active interview before making a decision': 'api.finishActiveInterviewBeforeDecision',
  'User has already applied to this vacancy': 'api.alreadyApplied',
  'Only the project owner can make this decision': 'api.ownerDecisionOnly',
  'Decision has already been made': 'api.decisionAlreadyMade',
  'Application has no interview': 'api.applicationNoInterview',
  'Interview must be completed before final decision': 'api.interviewMustCompleteForDecision',
  'Interview result is required before final decision': 'api.resultRequiredForDecision',
  'Project owner is already a member of the project': 'api.ownerAlreadyMember',
  'This user already has this role on the project': 'api.memberRoleDuplicate',
  'Only the assigned interviewer can manage this interview': 'api.interviewerManageOnly',
  'Only the assigned interviewer can manage this result': 'api.interviewerResultOnly',
  'Canceled interview cannot be changed': 'api.canceledInterviewLocked',
  'Completed interview cannot be changed': 'api.completedInterviewLocked',
  'Cannot assign interview for a final application': 'api.finalApplicationNoInterview',
  'Application already has an interview': 'api.applicationHasInterview',
  'Selected user is not an interviewer': 'api.userNotInterviewer',
  'Canceled interview cannot be completed': 'api.canceledInterviewNotCompletable',
  'Only a scheduled interview can be completed': 'api.onlyScheduledCompletable',
  'Completed interview cannot be canceled': 'api.completedInterviewNotCancelable',
  'Interview is already canceled': 'api.interviewAlreadyCanceled',
  'Candidate can view only own application result': 'api.candidateOwnResultOnly',
  'Interview must be completed before result can be created': 'api.interviewMustCompleteForResult',
  'Interview already has a result': 'api.interviewResultExists',
  'Only completed interview result can be updated': 'api.onlyCompletedResultUpdatable',
  'Only JPG, PNG, and WebP images are allowed': 'api.invalidImageType',
  'Image file is too large': 'api.imageTooLarge',
  'Image file is required': 'api.imageRequired',
};

const VALIDATION_DETAIL_KEYS = {
  'name is required': 'api.validation.nameRequired',
  'valid email is required': 'api.validation.emailInvalid',
  'password is required': 'api.validation.passwordRequired',
  'password must contain at least 6 characters': 'api.validation.passwordMin',
  'role must be CANDIDATE, INTERVIEWER, or PROJECT_MANAGER': 'api.validation.roleInvalid',
  'title is required': 'api.validation.titleRequired',
  'status must be OPEN, CLOSED, or PAUSED': 'api.validation.vacancyStatusInvalid',
  'date must be a valid date string': 'api.validation.dateInvalid',
  'score must be an integer from 0 to 10': 'api.validation.scoreInvalid',
  'recommendation must be recommended, not_recommended, reserve, or additional_interview': 'api.validation.recommendationInvalid',
  'current password is required to set a new password': 'api.validation.currentPasswordRequired',
  'new password must contain at least 6 characters': 'api.validation.newPasswordMin',
  'new password and confirmation must match': 'api.validation.passwordMismatch',
  'role_in_project is required': 'api.validation.roleInProjectRequired',
  'status must be accepted, rejected, or additional_interview': 'api.validation.decisionStatusInvalid',
};

const POSITIVE_INTEGER_DETAIL = /^(.+) must be a positive integer$/;

export function translateApiMessage(message, t) {
  if (!message || !t) {
    return message;
  }

  let key = API_ERROR_KEYS[message] || VALIDATION_DETAIL_KEYS[message];

  if (!key) {
    const match = String(message).match(POSITIVE_INTEGER_DETAIL);

    if (match) {
      return t('api.validation.positiveInteger', { field: match[1] });
    }

    return message;
  }

  const translated = t(key);

  return translated === key ? message : translated;
}

export function translateApiErrorPayload(response, t) {
  if (!response) {
    return t ? t('common.networkError') : 'Network error. Check backend availability.';
  }

  if (response.details?.length) {
    const summary = translateApiMessage(response.error, t)
      || (t ? t('api.validationFailed') : response.error);
    const details = response.details.map((detail) => translateApiMessage(detail, t));

    return `${summary}: ${details.join(', ')}`;
  }

  if (response.error) {
    return translateApiMessage(response.error, t)
      || (t ? t('common.requestFailed') : response.error);
  }

  return t ? t('common.requestFailed') : 'Request failed.';
}

const { normalizeOptionalContact } = require('./contacts');
const { PASSWORD_MIN_LENGTH, PASSWORD_MIN_ERROR } = require('./passwordPolicy');
const {
  collectTagInput,
  normalizeTagDisplayName,
  normalizeTagSlug,
  MAX_TAG_DISPLAY_LENGTH,
} = require('./tags');
const { parseListQuery, parsePagination } = require('./listQuery');

const ROLES = new Set(['CANDIDATE', 'INTERVIEWER', 'PROJECT_MANAGER']);
const ADMIN_PANEL_ROLES = new Set(['CANDIDATE', 'INTERVIEWER', 'PROJECT_MANAGER', 'ADMIN']);
const VACANCY_STATUSES = new Set(['OPEN', 'CLOSED', 'PAUSED', 'ARCHIVED']);
const INTERVIEW_RECOMMENDATIONS = new Set([
  'RECOMMENDED',
  'NOT_RECOMMENDED',
  'RESERVE',
  'ADDITIONAL_INTERVIEW',
]);

const ROLE_ALIASES = {
  candidate: 'CANDIDATE',
  interviewer: 'INTERVIEWER',
  project_manager: 'PROJECT_MANAGER',
  'project-manager': 'PROJECT_MANAGER',
  'project manager': 'PROJECT_MANAGER',
};

const ADMIN_ROLE_ALIASES = {
  ...ROLE_ALIASES,
  admin: 'ADMIN',
  administrator: 'ADMIN',
};

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

const MAX_BIO_LENGTH = 500;

function normalizeBio(bio) {
  if (bio === undefined || bio === null) {
    return null;
  }

  const value = String(bio).trim();

  if (!value) {
    return null;
  }

  if (value.length > MAX_BIO_LENGTH) {
    return undefined;
  }

  return value;
}

function normalizeGithubUsername(value) {
  if (value === undefined || value === null) {
    return null;
  }

  let username = String(value).trim();

  if (!username) {
    return null;
  }

  const urlMatch = username.match(/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/i);

  if (urlMatch) {
    username = urlMatch[1];
  }

  username = username.replace(/^@/, '');

  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(username)) {
    return undefined;
  }

  return username;
}

function normalizeRole(role) {
  const value = String(role || 'CANDIDATE').trim();
  const upperValue = value.toUpperCase();

  if (ROLES.has(upperValue)) {
    return upperValue;
  }

  return ROLE_ALIASES[value.toLowerCase()];
}

function normalizeAdminRole(role) {
  const value = String(role || '').trim();
  if (!value) {
    return undefined;
  }

  const upperValue = value.toUpperCase();

  if (ADMIN_PANEL_ROLES.has(upperValue)) {
    return upperValue;
  }

  return ADMIN_ROLE_ALIASES[value.toLowerCase()];
}

function normalizeVacancyStatus(status) {
  if (!status) {
    return 'OPEN';
  }

  const value = String(status).trim().toUpperCase();
  return VACANCY_STATUSES.has(value) ? value : undefined;
}

function normalizeInterviewRecommendation(recommendation) {
  const value = String(recommendation || '').trim().toUpperCase();

  if (INTERVIEW_RECOMMENDATIONS.has(value)) {
    return value;
  }

  return undefined;
}

function normalizeApplicationDecisionStatus(status) {
  const value = String(status || '').trim().toUpperCase();

  if (value === 'ACCEPTED' || value === 'REJECTED') {
    return value;
  }

  if (value === 'ADDITIONAL_INTERVIEW' || value === 'ADDITIONAL_INTERVIEW_REQUIRED') {
    return 'ADDITIONAL_INTERVIEW_REQUIRED';
  }

  return undefined;
}

function appendContactValidation(body, errors, value) {
  const phone = normalizeOptionalContact(body.contact_phone ?? body.contactPhone);
  const telegram = normalizeOptionalContact(body.contact_telegram ?? body.contactTelegram);
  const other = normalizeOptionalContact(body.contact_other ?? body.contactOther);

  if (
    (body.contact_phone !== undefined || body.contactPhone !== undefined)
    && body.contact_phone !== null
    && body.contactPhone !== null
    && String(body.contact_phone ?? body.contactPhone ?? '').trim()
    && phone === undefined
  ) {
    errors.push('contact phone is too long');
  }

  if (
    (body.contact_telegram !== undefined || body.contactTelegram !== undefined)
    && body.contact_telegram !== null
    && body.contactTelegram !== null
    && String(body.contact_telegram ?? body.contactTelegram ?? '').trim()
    && telegram === undefined
  ) {
    errors.push('contact telegram is too long');
  }

  if (
    (body.contact_other !== undefined || body.contactOther !== undefined)
    && body.contact_other !== null
    && body.contactOther !== null
    && String(body.contact_other ?? body.contactOther ?? '').trim()
    && other === undefined
  ) {
    errors.push('contact other is too long');
  }

  if (phone !== undefined) {
    value.contact_phone = phone;
  }

  if (telegram !== undefined) {
    value.contact_telegram = telegram;
  }

  if (other !== undefined) {
    value.contact_other = other;
  }

  return value;
}

function parsePositiveInt(value, fieldName) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    return { error: `${fieldName} must be a positive integer` };
  }

  return { value: parsed };
}

function parseBodyTags(value, errors) {
  const result = collectTagInput(value);
  errors.push(...result.errors);
  return result.tags.map((tag) => tag.slug);
}

function validateRegisterBody(body) {
  const errors = [];
  const name = String(body.name || '').trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');

  if (!isNonEmptyString(name)) {
    errors.push('name is required');
  }

  if (!email || !email.includes('@')) {
    errors.push('valid email is required');
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(PASSWORD_MIN_ERROR);
  }

  return {
    errors,
    value: { name, email, password },
  };
}

function validateLoginBody(body) {
  const errors = [];
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');

  if (!email || !email.includes('@')) {
    errors.push('valid email is required');
  }

  if (!password) {
    errors.push('password is required');
  }

  return {
    errors,
    value: { email, password },
  };
}

function validateProjectBody(body) {
  const errors = [];
  const name = String(body.name || '').trim();
  const description = isNonEmptyString(body.description) ? body.description.trim() : null;

  if (!isNonEmptyString(name)) {
    errors.push('name is required');
  }

  return {
    errors,
    value: { name, description },
  };
}

function validateVacancyBody(body) {
  const errors = [];
  const title = String(body.title || '').trim();
  const description = isNonEmptyString(body.description) ? body.description.trim() : null;
  const status = normalizeVacancyStatus(body.status);

  if (!isNonEmptyString(title)) {
    errors.push('title is required');
  }

  if (!status) {
    errors.push('status must be OPEN, CLOSED, PAUSED, or ARCHIVED');
  }

  const tags = parseBodyTags(body.tags, errors);
  const requirements = isNonEmptyString(body.requirements) ? body.requirements.trim() : null;
  const rolePosition = isNonEmptyString(body.role_position || body.rolePosition)
    ? String(body.role_position || body.rolePosition).trim()
    : null;

  const value = {
    title,
    description,
    requirements,
    role_position: rolePosition,
    status,
    tags,
  };

  appendVacancyContactValidation(body, errors, value);

  return { errors, value };
}

function appendVacancyContactValidation(body, errors, value) {
  const email = body.contact_email ?? body.contactEmail;
  const phone = body.contact_phone ?? body.contactPhone;
  const telegram = body.contact_telegram ?? body.contactTelegram;
  const other = body.contact_other ?? body.contactOther;

  if (email !== undefined) {
    const normalized = email === null || email === '' ? null : normalizeEmail(email);
    if (normalized && !normalized.includes('@')) {
      errors.push('contact_email must be a valid email');
    } else {
      value.contact_email = normalized;
    }
  }

  if (phone !== undefined) {
    value.contact_phone = normalizeOptionalContact(phone);
  }

  if (telegram !== undefined) {
    value.contact_telegram = normalizeOptionalContact(telegram);
  }

  if (other !== undefined) {
    value.contact_other = normalizeOptionalContact(other);
  }
}

function validateVacancyUpdateBody(body) {
  const errors = [];
  const value = {};

  if (body.title !== undefined) {
    const title = String(body.title || '').trim();
    if (!isNonEmptyString(title)) {
      errors.push('title cannot be empty');
    } else {
      value.title = title;
    }
  }

  if (body.description !== undefined) {
    value.description = isNonEmptyString(body.description) ? body.description.trim() : null;
  }

  if (body.requirements !== undefined) {
    value.requirements = isNonEmptyString(body.requirements) ? body.requirements.trim() : null;
  }

  if (body.role_position !== undefined || body.rolePosition !== undefined) {
    const rolePosition = body.role_position ?? body.rolePosition;
    value.role_position = isNonEmptyString(rolePosition) ? String(rolePosition).trim() : null;
  }

  if (body.status !== undefined) {
    const status = normalizeVacancyStatus(body.status);
    if (!status) {
      errors.push('status must be OPEN, CLOSED, PAUSED, or ARCHIVED');
    } else {
      value.status = status;
    }
  }

  if (body.tags !== undefined) {
    value.tags = parseBodyTags(body.tags, errors);
  }

  appendVacancyContactValidation(body, errors, value);

  if (!Object.keys(value).length) {
    errors.push('at least one field is required');
  }

  return { errors, value };
}

function validateProjectUpdateBody(body) {
  const errors = [];
  const value = {};

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!isNonEmptyString(name)) {
      errors.push('name cannot be empty');
    } else {
      value.name = name;
    }
  }

  if (body.description !== undefined) {
    value.description = isNonEmptyString(body.description) ? body.description.trim() : null;
  }

  if (body.tags !== undefined) {
    value.tags = parseBodyTags(body.tags, errors);
  }

  if (!Object.keys(value).length) {
    errors.push('at least one field is required');
  }

  return { errors, value };
}

function validateResendVerificationBody(body) {
  const errors = [];
  const email = normalizeEmail(body.email);

  if (!email || !email.includes('@')) {
    errors.push('valid email is required');
  }

  return { errors, value: { email } };
}

function validateForgotPasswordBody(body) {
  return validateResendVerificationBody(body);
}

function validateResetPasswordBody(body) {
  const errors = [];
  const token = String(body.token || '').trim();
  const password = String(body.password || '');

  if (!token) {
    errors.push('token is required');
  }

  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    errors.push(PASSWORD_MIN_ERROR);
  }

  return { errors, value: { token, password } };
}

function validateVerifyEmailQuery(query) {
  const errors = [];
  const token = String(query.token || '').trim();

  if (!token) {
    errors.push('token is required');
  }

  return { errors, value: { token } };
}

function finishListFilters(filters) {
  const errors = [...(filters.paginationErrors || [])];
  const {
    paginationErrors,
    sortInvalid,
    projectIdInvalid,
    ...value
  } = filters;

  if (sortInvalid) {
    errors.unshift('sort option is invalid');
  }

  if (projectIdInvalid) {
    errors.unshift('project_id must be a positive integer');
  }

  return { errors, value };
}

function validateListSearchQuery(query) {
  const filters = parseListQuery(query);
  return finishListFilters(filters);
}

function validateVacancySearchQuery(query) {
  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const result = finishListFilters(filters);

  if (filters.status) {
    const status = normalizeVacancyStatus(filters.status);

    if (!status) {
      result.errors.unshift('status must be OPEN, CLOSED, PAUSED, or ARCHIVED');
    } else {
      result.value.status = status;
    }
  }

  return result;
}

function validateUserIdParams(params) {
  const result = parsePositiveInt(params.userId, 'userId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { userId: result.value } };
}

function validateProjectParams(params) {
  const result = parsePositiveInt(params.projectId, 'projectId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { projectId: result.value } };
}

function validateVacancyParams(params) {
  const result = parsePositiveInt(params.vacancyId, 'vacancyId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { vacancyId: result.value } };
}

function validateApplicationParams(params) {
  const result = parsePositiveInt(params.applicationId, 'applicationId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { applicationId: result.value } };
}

function validateInterviewParams(params) {
  const result = parsePositiveInt(params.interviewId, 'interviewId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { interviewId: result.value } };
}

function validateAssignInterviewBody(body) {
  const errors = [];
  const rawInterviewerId = body.interviewer_id ?? body.interviewerId;
  const interviewerId = parsePositiveInt(rawInterviewerId, 'interviewer_id');

  if (interviewerId.error) {
    errors.push(interviewerId.error);
  }

  return {
    errors,
    value: { interviewer_id: interviewerId.value },
  };
}

function validateScheduleInterviewBody(body) {
  const errors = [];
  const rawDate = body.date;
  const date = new Date(rawDate);

  if (!rawDate || Number.isNaN(date.getTime())) {
    errors.push('date must be a valid date string');
  }

  return {
    errors,
    value: { date },
  };
}

function validateInterviewResultBody(body) {
  const errors = [];
  const score = Number(body.score);
  const comment = isNonEmptyString(body.comment) ? body.comment.trim() : null;
  const recommendation = normalizeInterviewRecommendation(body.recommendation);

  if (!Number.isInteger(score) || score < 0 || score > 10) {
    errors.push('score must be an integer from 0 to 10');
  }

  if (!recommendation) {
    errors.push('recommendation must be recommended, not_recommended, reserve, or additional_interview');
  }

  return {
    errors,
    value: { score, comment, recommendation },
  };
}

function validateProfileBody(body) {
  const errors = [];
  const name = String(body.name || '').trim();
  const hasEmailField = body.email !== undefined;
  const email = hasEmailField ? normalizeEmail(body.email) : undefined;
  const currentPassword = String(body.current_password || body.currentPassword || '');
  const newPassword = String(body.new_password || body.newPassword || '');
  const confirmPassword = String(body.confirm_password || body.confirmPassword || '');

  if (!isNonEmptyString(name)) {
    errors.push('name is required');
  }

  if (hasEmailField && (!email || !email.includes('@'))) {
    errors.push('valid email is required');
  }

  const wantsPasswordChange = Boolean(newPassword || currentPassword || confirmPassword);

  if (newPassword) {
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      errors.push(PASSWORD_MIN_ERROR);
    }

    if (newPassword !== confirmPassword) {
      errors.push('new password and confirmation must match');
    }
  }

  if (wantsPasswordChange && currentPassword && !newPassword) {
    errors.push('new password is required when current password is provided');
  }

  const bio = normalizeBio(body.bio);
  const githubUsername = normalizeGithubUsername(body.github_username ?? body.githubUsername);

  if (body.bio !== undefined && body.bio !== null && String(body.bio).trim() && bio === undefined) {
    errors.push('bio is too long');
  }

  if (
    (body.github_username !== undefined || body.githubUsername !== undefined)
    && String(body.github_username ?? body.githubUsername ?? '').trim()
    && githubUsername === undefined
  ) {
    errors.push('github username is invalid');
  }

  const value = {
    name,
    email: hasEmailField ? email : undefined,
    bio: bio === undefined ? undefined : bio,
    github_username: githubUsername === undefined ? undefined : githubUsername,
    currentPassword: currentPassword || null,
    newPassword: newPassword || null,
  };

  appendContactValidation(body, errors, value);

  return {
    errors,
    value,
  };
}

function validateUserSearchQuery(query) {
  const q = String(query.q || query.query || '').trim();
  const rawRole = query.role ? String(query.role).trim() : '';
  const role = rawRole ? normalizeRole(rawRole) : undefined;
  const pagination = parsePagination(query);
  const errors = [...pagination.errors];

  if (q.length < 2) {
    errors.push('search query must be at least 2 characters');
  }

  if (rawRole && (!role || !ROLES.has(role))) {
    errors.push('role filter is invalid');
  }

  return {
    errors,
    value: {
      q,
      role,
      limit: pagination.limit,
      offset: pagination.offset,
    },
  };
}

function validateProjectMemberBody(body) {
  const errors = [];
  const userId = parsePositiveInt(body.user_id ?? body.userId, 'user_id');
  const roleInProject = String(body.role_in_project || body.roleInProject || '').trim();

  if (userId.error) {
    errors.push(userId.error);
  }

  if (!isNonEmptyString(roleInProject)) {
    errors.push('role_in_project is required');
  }

  return {
    errors,
    value: {
      user_id: userId.value,
      role_in_project: roleInProject,
    },
  };
}

function validateProjectMemberParams(params) {
  const projectId = parsePositiveInt(params.projectId, 'projectId');
  const memberId = parsePositiveInt(params.memberId, 'memberId');

  const errors = [];

  if (projectId.error) {
    errors.push(projectId.error);
  }

  if (memberId.error) {
    errors.push(memberId.error);
  }

  return {
    errors,
    value: {
      projectId: projectId.value,
      memberId: memberId.value,
    },
  };
}

function validateProfileSetupBody(body) {
  const errors = [];
  const name = String(body.name || '').trim();
  const email = normalizeEmail(body.email);
  const role = normalizeRole(body.role);
  const bio = normalizeBio(body.bio);
  const githubUsername = normalizeGithubUsername(body.github_username ?? body.githubUsername);

  if (!isNonEmptyString(name)) {
    errors.push('name is required');
  }

  if (!email || !email.includes('@')) {
    errors.push('valid email is required');
  }

  if (!role) {
    errors.push('role must be CANDIDATE, INTERVIEWER, or PROJECT_MANAGER');
  }

  if (body.bio !== undefined && body.bio !== null && String(body.bio).trim() && bio === undefined) {
    errors.push('bio is too long');
  }

  if (
    (body.github_username !== undefined || body.githubUsername !== undefined)
    && String(body.github_username ?? body.githubUsername ?? '').trim()
    && githubUsername === undefined
  ) {
    errors.push('github username is invalid');
  }

  const value = {
    name,
    email,
    role,
    bio: bio === undefined ? null : bio,
    github_username: githubUsername === undefined ? null : githubUsername,
  };

  appendContactValidation(body, errors, value);

  return {
    errors,
    value,
  };
}

function validateApplyBody(body) {
  const errors = [];
  const value = {};

  appendContactValidation(body, errors, value);

  return { errors, value };
}

function validateApplicationDecisionBody(body) {
  const errors = [];
  const status = normalizeApplicationDecisionStatus(body.status);
  const comment = isNonEmptyString(body.comment) ? body.comment.trim() : null;

  if (!status) {
    errors.push('status must be accepted, rejected, or additional_interview');
  }

  return {
    errors,
    value: { status, comment },
  };
}


function validatePasswordSetBody(body) {
  const errors = [];
  const password = String(body.password || '');
  const confirmPassword = String(body.confirm_password || body.confirmPassword || '');

  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    errors.push(!password ? 'password is required' : PASSWORD_MIN_ERROR);
  }

  if (confirmPassword && confirmPassword !== password) {
    errors.push('new password and confirmation must match');
  }

  return { errors, value: { password } };
}

function validatePasswordChangeBody(body) {
  const errors = [];
  const currentPassword = String(body.current_password || body.currentPassword || '');
  const newPassword = String(body.new_password || body.newPassword || '');
  const confirmPassword = String(body.confirm_password || body.confirmPassword || '');

  if (!currentPassword) {
    errors.push('current password is required');
  }

  if (!newPassword || newPassword.length < PASSWORD_MIN_LENGTH) {
    errors.push(!newPassword ? 'new password is required' : PASSWORD_MIN_ERROR);
  }

  if (confirmPassword && confirmPassword !== newPassword) {
    errors.push('new password and confirmation must match');
  }

  return { errors, value: { currentPassword, newPassword } };
}

function validateReauthBody(body) {
  const errors = [];
  const password = String(body.password || '');

  if (!password) {
    errors.push('password is required');
  }

  return { errors, value: { password } };
}

function validateTagBody(body) {
  const errors = [];
  const result = collectTagInput(body.name);

  if (!result.tags.length) {
    errors.push('tag name is required');
  }

  errors.push(...result.errors);

  return {
    errors,
    value: result.tags[0] ? { tag: result.tags[0] } : {},
  };
}

function parseSortQuery(query, defaultSort = 'newest') {
  const filters = parseListQuery(query, { defaultSort });
  const errors = [...filters.paginationErrors];

  if (filters.sortInvalid) {
    errors.unshift('sort option is invalid');
  }

  return {
    filters,
    errors,
  };
}

function validateNotificationListQuery(query) {
  const { filters, errors } = parseSortQuery(query);
  let status = 'all';
  const rawStatus = query.status ?? query.read;

  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    const normalized = String(rawStatus).trim().toLowerCase();

    if (['all', 'read', 'unread'].includes(normalized)) {
      status = normalized;
    } else if (normalized === 'true') {
      status = 'read';
    } else if (normalized === 'false') {
      status = 'unread';
    } else {
      errors.push('read filter is invalid');
    }
  }

  return {
    errors,
    value: {
      limit: filters.limit,
      offset: filters.offset,
      status,
    },
  };
}

function validateNotificationParams(params) {
  const result = parsePositiveInt(params.notificationId, 'notificationId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { notificationId: result.value } };
}

function validateAdminUserIdParams(params) {
  const result = parsePositiveInt(params.userId, 'userId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { userId: result.value } };
}

function validateTagIdParams(params) {
  const result = parsePositiveInt(params.tagId, 'tagId');

  return result.error
    ? { errors: [result.error], value: {} }
    : { errors: [], value: { tagId: result.value } };
}

function validateAdminUserListQuery(query) {
  const { filters, errors } = parseSortQuery(query);
  let role;
  const rawRole = query.role ? String(query.role).trim() : '';

  if (rawRole) {
    role = normalizeAdminRole(rawRole);
    if (!role) {
      errors.push('role filter is invalid');
    }
  }

  let status = 'all';
  const rawStatus = query.status ?? query.active ?? query.is_active;

  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    const normalized = String(rawStatus).trim().toLowerCase();

    if (['all', 'active', 'blocked'].includes(normalized)) {
      status = normalized;
    } else if (['true', '1'].includes(normalized)) {
      status = 'active';
    } else if (['false', '0'].includes(normalized)) {
      status = 'blocked';
    } else {
      errors.push('status filter is invalid');
    }
  }

  return {
    errors,
    value: {
      q: filters.q,
      role,
      status,
      sort: filters.sort,
      limit: filters.limit,
      offset: filters.offset,
    },
  };
}

function validateAdminProjectListQuery(query) {
  const { filters, errors } = parseSortQuery(query);
  let moderationStatus = 'all';
  const rawModeration = query.moderation_status ?? query.moderationStatus ?? query.visibility;

  if (rawModeration !== undefined && rawModeration !== null && rawModeration !== '') {
    const normalized = String(rawModeration).trim().toLowerCase();

    if (['all', 'visible', 'hidden'].includes(normalized)) {
      moderationStatus = normalized;
    } else {
      errors.push('moderation status filter is invalid');
    }
  }

  return {
    errors,
    value: {
      q: filters.q,
      moderation_status: moderationStatus,
      sort: filters.sort,
      limit: filters.limit,
      offset: filters.offset,
    },
  };
}

function validateAdminVacancyListQuery(query) {
  const { filters, errors } = parseSortQuery(query);
  let moderationStatus = 'all';
  const rawModeration = query.moderation_status ?? query.moderationStatus ?? query.visibility;

  if (rawModeration !== undefined && rawModeration !== null && rawModeration !== '') {
    const normalized = String(rawModeration).trim().toLowerCase();

    if (['all', 'visible', 'hidden'].includes(normalized)) {
      moderationStatus = normalized;
    } else {
      errors.push('moderation status filter is invalid');
    }
  }

  if (filters.projectIdInvalid) {
    errors.push('project_id must be a positive integer');
  }

  let status;
  if (filters.status) {
    status = normalizeVacancyStatus(filters.status);
    if (!status) {
      errors.push('status must be OPEN, CLOSED, PAUSED, or ARCHIVED');
    }
  }

  return {
    errors,
    value: {
      q: filters.q,
      moderation_status: moderationStatus,
      status,
      project_id: filters.projectId,
      sort: filters.sort,
      limit: filters.limit,
      offset: filters.offset,
    },
  };
}

function validateAdminTagListQuery(query) {
  const { filters, errors } = parseSortQuery(query);
  let availability = 'all';
  const rawAvailability = query.availability ?? query.is_active ?? query.active ?? query.status;

  if (rawAvailability !== undefined && rawAvailability !== null && rawAvailability !== '') {
    const normalized = String(rawAvailability).trim().toLowerCase();

    if (['all', 'active', 'inactive'].includes(normalized)) {
      availability = normalized;
    } else if (['true', '1'].includes(normalized)) {
      availability = 'active';
    } else if (['false', '0'].includes(normalized)) {
      availability = 'inactive';
    } else {
      errors.push('availability filter is invalid');
    }
  }

  return {
    errors,
    value: {
      q: filters.q,
      availability,
      sort: filters.sort,
      limit: filters.limit,
      offset: filters.offset,
    },
  };
}

function normalizeOptionalReason(body, errors) {
  if (body?.reason === undefined || body?.reason === null) {
    return null;
  }

  const reason = String(body.reason).trim();

  if (reason.length > 500) {
    errors.push('reason is too long');
    return null;
  }

  return reason || null;
}

function validateAdminBlockBody(body) {
  const errors = [];
  const reason = normalizeOptionalReason(body, errors);

  return {
    errors,
    value: { reason },
  };
}

function validateAdminUserStatusBody(body) {
  const errors = [];
  let active;
  const raw = body.is_active ?? body.active ?? body.status ?? body.blocked;

  if (typeof raw === 'boolean') {
    active = raw;
  } else if (raw !== undefined && raw !== null && raw !== '') {
    const normalized = String(raw).trim().toLowerCase();

    if (['true', '1', 'active'].includes(normalized)) {
      active = true;
    } else if (['false', '0', 'blocked'].includes(normalized)) {
      active = false;
    }
  }

  if (typeof active !== 'boolean') {
    errors.push('is_active must be a boolean');
  }

  return {
    errors,
    value: typeof active === 'boolean' ? { active } : {},
  };
}

function validateAdminRoleUpdateBody(body) {
  const errors = [];
  const role = normalizeAdminRole(body.role);

  if (!role) {
    errors.push('role must be CANDIDATE, INTERVIEWER, PROJECT_MANAGER, or ADMIN');
  }

  return {
    errors,
    value: role ? { role } : {},
  };
}

function validateAdminModerationBody(body) {
  const errors = [];
  const rawStatus = body.status ?? body.moderation_status ?? body.moderationStatus;
  const rawAction = body.action;
  let moderationStatus;

  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    const normalized = String(rawStatus).trim().toLowerCase();

    if (['visible', 'restore', 'show'].includes(normalized)) {
      moderationStatus = 'VISIBLE';
    } else if (['hidden', 'hide'].includes(normalized)) {
      moderationStatus = 'HIDDEN';
    } else {
      errors.push('status must be visible or hidden');
    }
  } else if (rawAction !== undefined && rawAction !== null && rawAction !== '') {
    const normalized = String(rawAction).trim().toLowerCase();

    if (['restore', 'show', 'visible'].includes(normalized)) {
      moderationStatus = 'VISIBLE';
    } else if (['hide', 'hidden'].includes(normalized)) {
      moderationStatus = 'HIDDEN';
    } else {
      errors.push('action must be hide or restore');
    }
  } else {
    errors.push('status must be visible or hidden');
  }

  const reason = normalizeOptionalReason(body, errors);

  return {
    errors,
    value: moderationStatus ? { moderation_status: moderationStatus, reason } : {},
  };
}

function validateAdminTagCreateBody(body) {
  const errors = [];
  const rawName = body.display_name ?? body.displayName ?? body.name;
  const result = collectTagInput(rawName);

  if (!result.tags.length) {
    errors.push('tag name is required');
  }

  errors.push(...result.errors);
  const tag = result.tags[0];

  return {
    errors,
    value: tag ? { slug: tag.slug, display_name: tag.displayName } : {},
  };
}

function parseBooleanField(value) {
  if (typeof value === 'boolean') {
    return value;
  }

  if (value === 'true' || value === '1' || value === 1) {
    return true;
  }

  if (value === 'false' || value === '0' || value === 0) {
    return false;
  }

  return undefined;
}

function validateAdminTagUpdateBody(body) {
  const errors = [];
  const value = {};
  const rawDisplayName = body.display_name ?? body.displayName;

  if (rawDisplayName !== undefined) {
    const displayName = normalizeTagDisplayName(rawDisplayName);

    if (!displayName) {
      errors.push('display_name cannot be empty');
    } else if (displayName.length > MAX_TAG_DISPLAY_LENGTH) {
      errors.push('display_name is too long');
    } else if (!normalizeTagSlug(displayName)) {
      errors.push('display_name is invalid');
    } else {
      value.display_name = displayName;
    }
  }

  const rawActive = body.is_active ?? body.isActive ?? body.active;
  if (rawActive !== undefined) {
    const active = parseBooleanField(rawActive);

    if (typeof active !== 'boolean') {
      errors.push('is_active must be a boolean');
    } else {
      value.is_active = active;
    }
  }

  if (!Object.keys(value).length && !errors.length) {
    errors.push('at least one field is required');
  }

  return {
    errors,
    value,
  };
}

function validateAdminTagAvailabilityBody(body) {
  const errors = [];
  const active = parseBooleanField(body.is_active ?? body.isActive ?? body.active);

  if (typeof active !== 'boolean') {
    errors.push('is_active must be a boolean');
  }

  return {
    errors,
    value: typeof active === 'boolean' ? { is_active: active } : {},
  };
}

module.exports = {
  normalizeEmail,
  normalizeRole,
  validateRegisterBody,
  validateLoginBody,
  validateProfileBody,
  validateProfileSetupBody,
  validateProjectBody,
  validateProjectUpdateBody,
  validateVacancyBody,
  validateVacancyUpdateBody,
  validateResendVerificationBody,
  validateForgotPasswordBody,
  validateResetPasswordBody,
  validateVerifyEmailQuery,
  validateUserIdParams,
  validateProjectParams,
  validateVacancyParams,
  validateApplicationParams,
  validateInterviewParams,
  validateAssignInterviewBody,
  validateScheduleInterviewBody,
  validateInterviewResultBody,
  validateApplicationDecisionBody,
  validateApplyBody,
  validateUserSearchQuery,
  validateProjectMemberBody,
  validateProjectMemberParams,
  validateListSearchQuery,
  validateVacancySearchQuery,
  validatePasswordSetBody,
  validatePasswordChangeBody,
  validateReauthBody,
  validateTagBody,
  normalizeAdminRole,
  validateNotificationListQuery,
  validateNotificationParams,
  validateAdminUserIdParams,
  validateTagIdParams,
  validateAdminUserListQuery,
  validateAdminProjectListQuery,
  validateAdminVacancyListQuery,
  validateAdminTagListQuery,
  validateAdminBlockBody,
  validateAdminUserStatusBody,
  validateAdminRoleUpdateBody,
  validateAdminModerationBody,
  validateAdminTagCreateBody,
  validateAdminTagUpdateBody,
  validateAdminTagAvailabilityBody,
};

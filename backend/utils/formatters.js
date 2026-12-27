const { formatUserContacts, formatPublicContactSummary } = require('./contacts');
const {
  sortInterviews,
  getActiveInterview,
  getLatestInterview,
} = require('./interviewHelpers');

function formatEnum(value) {
  return value ? value.toLowerCase() : value;
}

function formatUser(user) {
  const usesPassword = Boolean(user.password_hash);

  return {
    user_id: user.user_id,
    name: user.name,
    email: user.email,
    pending_email: user.pending_email || null,
    role: formatEnum(user.role),
    avatar_url: user.avatar_url || null,
    bio: user.bio || null,
    github_username: user.github_username || null,
    contacts: formatUserContacts(user),
    email_verified: Boolean(user.email_verified),
    uses_password: usesPassword,
    onboarding_completed: Boolean(user.onboarding_completed),
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function formatUserSummary(user) {
  return {
    user_id: user.user_id,
    name: user.name,
    email: user.email,
    role: formatEnum(user.role),
    avatar_url: user.avatar_url || null,
  };
}

function formatPublicUser(user) {
  return {
    user_id: user.user_id,
    name: user.name,
    role: formatEnum(user.role),
    avatar_url: user.avatar_url || null,
    bio: user.bio || null,
    github_username: user.github_username || null,
    created_at: user.created_at,
  };
}

function formatPublicProfile(user, rating) {
  return {
    user: {
      ...formatPublicUser(user),
      contact_summary: formatPublicContactSummary(user),
    },
    rating: {
      value: rating.value,
      average_score: rating.average_score,
      scale_max: rating.scale_max,
      sample_size: rating.sample_size,
      badges: rating.badges,
      statistics: rating.statistics,
      history: rating.history,
    },
    projects: rating.projects,
    activity_summary: rating.statistics,
  };
}

function formatTag(tag) {
  const slug = tag.slug || tag.name;
  const label = tag.display_name || tag.displayName || tag.name || slug;

  return {
    tag_id: tag.tag_id,
    name: slug,
    slug,
    label,
    display_name: label,
  };
}

function formatProjectTags(project) {
  if (!Array.isArray(project?.tags)) {
    return [];
  }

  return project.tags
    .map((entry) => entry.tag)
    .filter(Boolean)
    .map(formatTag)
    .sort((left, right) => left.label.localeCompare(right.label));
}

function formatProject(project) {
  const openVacancies = Array.isArray(project.vacancies) ? project.vacancies : [];

  return {
    project_id: project.project_id,
    name: project.name,
    description: project.description,
    cover_image_url: project.cover_image_url || null,
    owner_id: project.owner_id,
    owner: project.owner ? formatPublicUser(project.owner) : undefined,
    tags: formatProjectTags(project),
    open_vacancy_count: openVacancies.length,
    created_at: project.created_at,
    updated_at: project.updated_at,
  };
}

function formatVacancyTags(vacancy) {
  if (!Array.isArray(vacancy?.tags)) {
    return [];
  }

  return vacancy.tags
    .map((entry) => entry.tag)
    .filter(Boolean)
    .map(formatTag)
    .sort((left, right) => left.label.localeCompare(right.label));
}

function formatVacancyContacts(vacancy) {
  return {
    email: vacancy.contact_email || null,
    phone: vacancy.contact_phone || null,
    telegram: vacancy.contact_telegram || null,
    other: vacancy.contact_other || null,
  };
}

function formatVacancy(vacancy) {
  return {
    vacancy_id: vacancy.vacancy_id,
    title: vacancy.title,
    description: vacancy.description,
    requirements: vacancy.requirements || null,
    role_position: vacancy.role_position || null,
    status: formatEnum(vacancy.status),
    project_id: vacancy.project_id,
    project: vacancy.project ? formatProject(vacancy.project) : undefined,
    tags: formatVacancyTags(vacancy),
    contacts: formatVacancyContacts(vacancy),
    created_at: vacancy.created_at,
    updated_at: vacancy.updated_at,
  };
}

function formatInterviewResultBrief(result) {
  if (!result) {
    return undefined;
  }

  return {
    result_id: result.result_id,
    score: result.score,
    comment: result.comment,
    recommendation: formatEnum(result.recommendation),
  };
}

function formatInterview(interview, options = {}) {
  const candidate = interview.application?.user || options.candidate;
  const payload = {
    interview_id: interview.interview_id,
    application_id: interview.application_id,
    round_number: interview.round_number,
    interviewer_id: interview.interviewer_id,
    date: interview.date,
    status: formatEnum(interview.status),
    interviewer: interview.interviewer ? formatPublicUser(interview.interviewer) : undefined,
    result: formatInterviewResultBrief(interview.result),
    created_at: interview.created_at,
    updated_at: interview.updated_at,
  };

  if (options.includeContacts) {
    payload.candidate_contacts = candidate ? formatUserContacts(candidate) : null;
    payload.interviewer_contacts = interview.interviewer
      ? formatUserContacts(interview.interviewer)
      : null;
  }

  if (options.includeApplication && interview.application) {
    payload.application = {
      application_id: interview.application.application_id,
      user_id: interview.application.user_id,
      vacancy_id: interview.application.vacancy_id,
      status: formatEnum(interview.application.status),
      vacancy: interview.application.vacancy
        ? formatVacancy(interview.application.vacancy)
        : undefined,
      candidate: candidate ? formatPublicUser(candidate) : undefined,
    };
  }

  return payload;
}

function formatApplication(application, options = {}) {
  const interviews = sortInterviews(application.interviews || []);
  const activeInterview = getActiveInterview(interviews);
  const latestInterview = getLatestInterview(interviews);
  const interviewOptions = {
    includeContacts: options.includeContacts,
    includeApplication: false,
    candidate: application.user,
  };
  const candidate = application.user
    ? (options.includeCandidatePrivate ? formatUser(application.user) : formatPublicUser(application.user))
    : undefined;

  return {
    application_id: application.application_id,
    user_id: application.user_id,
    vacancy_id: application.vacancy_id,
    status: formatEnum(application.status),
    decision_by: application.decision_by,
    decision_comment: application.decision_comment,
    decision_at: application.decision_at,
    vacancy: application.vacancy ? formatVacancy(application.vacancy) : undefined,
    candidate,
    interviews: interviews.map((interview) => formatInterview(interview, interviewOptions)),
    history: (application.events || []).map((event) => ({
      event_id: event.event_id,
      type: event.event_type,
      from_status: event.from_status ? formatEnum(event.from_status) : null,
      to_status: event.to_status ? formatEnum(event.to_status) : null,
      details: event.details || null,
      actor: event.actor ? formatPublicUser(event.actor) : null,
      created_at: event.created_at,
    })),
    interview: activeInterview
      ? formatInterview(activeInterview, interviewOptions)
      : (latestInterview ? formatInterview(latestInterview, interviewOptions) : undefined),
    active_interview: activeInterview
      ? formatInterview(activeInterview, interviewOptions)
      : undefined,
    interview_rounds: interviews.length,
    created_at: application.created_at,
    updated_at: application.updated_at,
  };
}

function formatProjectMember(member, rating = null) {
  return {
    id: member.id,
    project_id: member.project_id,
    user_id: member.user_id,
    role_in_project: member.role_in_project,
    user: member.user ? formatPublicUser(member.user) : undefined,
    rating: rating
      ? {
          value: rating.value,
          average_score: rating.average_score,
          scale_max: rating.scale_max,
          sample_size: rating.sample_size,
        }
      : null,
    created_at: member.created_at,
    updated_at: member.updated_at,
  };
}

function formatInterviewResult(result, options = {}) {
  return {
    result_id: result.result_id,
    interview_id: result.interview_id,
    score: result.score,
    comment: result.comment,
    recommendation: formatEnum(result.recommendation),
    interview: result.interview
      ? formatInterview(result.interview, {
        includeApplication: true,
        includeContacts: Boolean(options.includeContacts),
      })
      : undefined,
    created_at: result.created_at,
    updated_at: result.updated_at,
  };
}

function formatNotification(notification) {
  return {
    notification_id: notification.notification_id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    link: notification.link || null,
    data: notification.data || null,
    read: Boolean(notification.read_at),
    read_at: notification.read_at || null,
    created_at: notification.created_at,
  };
}

function formatModeration(entity) {
  return {
    moderation_status: formatEnum(entity.moderation_status || 'VISIBLE'),
    moderation_reason: entity.moderation_reason || null,
    moderated_at: entity.moderated_at || null,
    moderated_by: entity.moderatedBy ? formatPublicUser(entity.moderatedBy) : null,
  };
}

function formatAdminProject(project) {
  const openVacancies = Array.isArray(project.vacancies) ? project.vacancies : [];

  return {
    ...formatProject(project),
    open_vacancy_count: openVacancies.length,
    vacancies_count: project._count?.vacancies ?? project.vacancies_count ?? openVacancies.length,
    ...formatModeration(project),
  };
}

function formatAdminVacancy(vacancy) {
  return {
    ...formatVacancy(vacancy),
    applications_count: vacancy._count?.applications ?? vacancy.applications_count ?? 0,
    ...formatModeration(vacancy),
  };
}

function formatAdminUser(user) {
  return {
    user_id: user.user_id,
    name: user.name,
    email: user.email,
    role: formatEnum(user.role),
    avatar_url: user.avatar_url || null,
    bio: user.bio || null,
    github_username: user.github_username || null,
    contacts: formatUserContacts(user),
    email_verified: Boolean(user.email_verified),
    onboarding_completed: Boolean(user.onboarding_completed),
    is_active: user.is_active !== false,
    blocked_at: user.blocked_at || null,
    blocked_reason: user.blocked_reason || null,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

function formatAdminTag(tag) {
  const base = formatTag(tag);
  const projectCount = tag._count?.projectTags ?? tag.project_count ?? 0;
  const vacancyCount = tag._count?.vacancies ?? tag.vacancy_count ?? 0;

  return {
    ...base,
    is_active: tag.is_active !== false,
    usage_count: projectCount + vacancyCount,
    project_count: projectCount,
    vacancy_count: vacancyCount,
    created_at: tag.created_at || null,
  };
}

module.exports = {
  formatUser,
  formatUserSummary,
  formatPublicUser,
  formatPublicProfile,
  formatTag,
  formatProject,
  formatVacancy,
  formatApplication,
  formatProjectMember,
  formatInterview,
  formatInterviewResult,
  formatNotification,
  formatAdminUser,
  formatAdminTag,
  formatAdminProject,
  formatAdminVacancy,
};

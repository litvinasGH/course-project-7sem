const MEMBER_ROLE_PM = 'Project Manager';
const MEMBER_ROLE_INTERVIEWER = 'Interviewer';
const MEMBER_ROLE_CANDIDATE_GENERIC = 'Candidate';

const GENERIC_CANDIDATE_ROLE_NORMALIZED = new Set([
  'candidate',
  'кандидат',
]);

const SYSTEM_SYNC_ROLES = new Set([
  MEMBER_ROLE_PM,
  MEMBER_ROLE_INTERVIEWER,
  MEMBER_ROLE_CANDIDATE_GENERIC,
]);

function normalizeRoleKey(role) {
  return String(role || '').trim().toLowerCase();
}

function isGenericCandidateRole(role) {
  return GENERIC_CANDIDATE_ROLE_NORMALIZED.has(normalizeRoleKey(role));
}

function isVacancyTitleRole(role, vacancies) {
  const normalized = normalizeRoleKey(role);
  return vacancies.some((vacancy) => normalizeRoleKey(vacancy.title) === normalized);
}

function isOwnerProjectManager(member, project) {
  return member.user_id === project.owner_id
    && member.role_in_project === MEMBER_ROLE_PM;
}

function shouldPruneStaleMember(member, project, entryKeys) {
  const key = `${member.user_id}:${member.role_in_project}`;
  if (entryKeys.has(key)) {
    return false;
  }

  if (isOwnerProjectManager(member, project)) {
    return false;
  }

  if (SYSTEM_SYNC_ROLES.has(member.role_in_project)) {
    return true;
  }

  if (isGenericCandidateRole(member.role_in_project)) {
    return true;
  }

  if (isVacancyTitleRole(member.role_in_project, project.vacancies)) {
    return true;
  }

  return false;
}

function memberEntryKey(userId, roleInProject) {
  return `${userId}:${roleInProject}`;
}

module.exports = {
  MEMBER_ROLE_PM,
  MEMBER_ROLE_INTERVIEWER,
  MEMBER_ROLE_CANDIDATE_GENERIC,
  SYSTEM_SYNC_ROLES,
  normalizeRoleKey,
  isGenericCandidateRole,
  isVacancyTitleRole,
  isOwnerProjectManager,
  shouldPruneStaleMember,
  memberEntryKey,
};

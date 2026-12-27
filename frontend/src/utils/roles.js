export const ROLE_OPTIONS = [
  { value: 'CANDIDATE', roleKey: 'candidate' },
  { value: 'INTERVIEWER', roleKey: 'interviewer' },
  { value: 'PROJECT_MANAGER', roleKey: 'project_manager' },
];

export function isManager(user) {
  return user?.role === 'project_manager';
}

export function isCandidate(user) {
  return user?.role === 'candidate';
}

export function isInterviewer(user) {
  return user?.role === 'interviewer';
}

export function isAdmin(user) {
  return user?.role === 'admin';
}

export function ownsProject(user, project) {
  return Boolean(user?.user_id && project?.owner_id && user.user_id === project.owner_id);
}

export function canBrowseProjects(user) {
  return isCandidate(user) || isManager(user);
}

export function homePathForUser(user) {
  if (!user) {
    return '/login';
  }

  if (isAdmin(user)) {
    return '/admin/overview';
  }

  if (isInterviewer(user)) {
    return '/interviews';
  }

  if (isCandidate(user)) {
    return '/projects';
  }

  return '/projects';
}

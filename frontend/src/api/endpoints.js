import api from './client';

export const authApi = {
  csrf: () => api.get('/auth/csrf'),
  login: (data) => api.post('/auth/login', data, { skipAuthExpired: true }),
  register: (data) => api.post('/auth/register', data, { skipAuthExpired: true }),
  logout: () => api.post('/auth/logout'),
  verifyEmail: (token) => api.get('/auth/verify-email', { params: { token } }),
  resendVerification: (data) => api.post('/auth/resend-verification', data),
  resendEmailChange: (data) => api.post('/auth/email-change/resend', data),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  me: () => api.get('/auth/me', { skipAuthExpired: true }),
  security: () => api.get('/auth/security'),
  setPassword: (data) => api.post('/auth/security/password', data),
  changePassword: (data) => api.put('/auth/security/password', data),
  removePassword: () => api.delete('/auth/security/password'),
  unlinkOAuth: (provider) => api.delete(`/auth/security/oauth/${provider}`),
  reauthPassword: (password) => api.post('/auth/security/reauth', { password }),
  updateProfile: (data) => api.patch('/auth/profile', data),
  completeOnboarding: (data) => api.patch('/auth/profile/setup', data),
  uploadAvatar: (formData) => api.post('/auth/profile/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const userApi = {
  getPublicProfile: (userId) => api.get(`/users/${userId}/public`),
  search: ({ q, role, limit, offset }) => api.get('/users/search', {
    params: {
      q,
      ...(role ? { role } : {}),
      ...(limit ? { limit } : {}),
      ...(offset ? { offset } : {}),
    },
  }),
};

export const tagApi = {
  list: () => api.get('/tags'),
};

export const notificationApi = {
  list: (params) => api.get('/notifications', { params }),
  unreadCount: () => api.get('/notifications/unread-count'),
  markRead: (notificationId) => api.patch(`/notifications/${notificationId}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (notificationId) => api.delete(`/notifications/${notificationId}`),
};

export const adminApi = {
  overview: () => api.get('/admin/overview'),
  users: (params) => api.get('/admin/users', { params }),
  user: (userId) => api.get(`/admin/users/${userId}`),
  userActivity: (userId) => api.get(`/admin/users/${userId}/activity`),
  blockUser: (userId, reason) => api.post(
    `/admin/users/${userId}/block`,
    reason ? { reason } : {},
  ),
  unblockUser: (userId) => api.post(`/admin/users/${userId}/unblock`, {}),
  updateUserRole: (userId, role) => api.patch(`/admin/users/${userId}/role`, { role }),
  projects: (params) => api.get('/admin/projects', { params }),
  project: (projectId) => api.get(`/admin/projects/${projectId}`),
  moderateProject: (projectId, data) => api.patch(`/admin/projects/${projectId}/moderation`, data),
  vacancies: (params) => api.get('/admin/vacancies', { params }),
  vacancy: (vacancyId) => api.get(`/admin/vacancies/${vacancyId}`),
  moderateVacancy: (vacancyId, data) => api.patch(`/admin/vacancies/${vacancyId}/moderation`, data),
  tags: (params) => api.get('/admin/tags', { params }),
  tag: (tagId) => api.get(`/admin/tags/${tagId}`),
  createTag: (data) => api.post('/admin/tags', data),
  updateTag: (tagId, data) => api.patch(`/admin/tags/${tagId}`, data),
  setTagAvailability: (tagId, isActive) => api.patch(
    `/admin/tags/${tagId}/availability`,
    { is_active: isActive },
  ),
};

export const projectApi = {
  list: (params) => api.get('/projects', { params }),
  get: (projectId) => api.get(`/projects/${projectId}`),
  create: (data) => api.post('/projects', data),
  update: (projectId, data) => api.patch(`/projects/${projectId}`, data),
  delete: (projectId) => api.delete(`/projects/${projectId}`),
  vacancies: (projectId, params) => api.get(`/projects/${projectId}/vacancies`, { params }),
  createVacancy: (projectId, data) => api.post(`/projects/${projectId}/vacancies`, data),
  members: (projectId, params) => api.get(`/projects/${projectId}/members`, { params }),
  addMember: (projectId, data) => api.post(`/projects/${projectId}/members`, data),
  removeMember: (projectId, memberId) => api.delete(`/projects/${projectId}/members/${memberId}`),
  uploadCover: (projectId, formData) => api.post(`/projects/${projectId}/cover`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const vacancyApi = {
  search: (params) => api.get('/vacancies', { params }),
  get: (vacancyId) => api.get(`/vacancies/${vacancyId}`),
  update: (vacancyId, data) => api.patch(`/vacancies/${vacancyId}`, data),
  delete: (vacancyId) => api.delete(`/vacancies/${vacancyId}`),
  applications: (vacancyId, params) => api.get(`/vacancies/${vacancyId}/applications`, { params }),
  apply: (vacancyId, data = {}) => api.post(`/vacancies/${vacancyId}/applications`, data),
};

export const applicationApi = {
  mine: (params) => api.get('/applications/my', { params }),
  result: (applicationId) => api.get(`/applications/${applicationId}/result`),
  withdraw: (applicationId) => api.post(`/applications/${applicationId}/withdraw`),
  decide: (applicationId, data) => api.put(`/applications/${applicationId}/decision`, data),
  assignInterview: (applicationId, interviewer) => (
    api.post(`/applications/${applicationId}/interview`, {
      interviewer_id: interviewer.user_id,
    })
  ),
};

export const interviewApi = {
  assigned: (params) => api.get('/interviews/assigned/my', { params }),
  schedule: (interviewId, date) => api.put(`/interviews/${interviewId}/schedule`, { date }),
  complete: (interviewId) => api.put(`/interviews/${interviewId}/complete`, {}),
  cancel: (interviewId) => api.put(`/interviews/${interviewId}/cancel`, {}),
  result: (interviewId) => api.get(`/interviews/${interviewId}/result`),
  createResult: (interviewId, data) => api.post(`/interviews/${interviewId}/result`, data),
  updateResult: (interviewId, data) => api.put(`/interviews/${interviewId}/result`, data),
};

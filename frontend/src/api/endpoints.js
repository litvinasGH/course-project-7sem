import api from './client';

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  verifyEmail: (token) => api.get('/auth/verify-email', { params: { token } }),
  resendVerification: (data) => api.post('/auth/resend-verification', data),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  me: () => api.get('/auth/me'),
  updateProfile: (data) => api.patch('/auth/profile', data),
  completeOnboarding: (data) => api.patch('/auth/profile/setup', data),
  uploadAvatar: (formData) => api.post('/auth/profile/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const userApi = {
  getPublicProfile: (userId) => api.get(`/users/${userId}/public`),
  search: ({ q, role, limit }) => api.get('/users/search', {
    params: {
      q,
      ...(role ? { role } : {}),
      ...(limit ? { limit } : {}),
    },
  }),
};

export const tagApi = {
  list: () => api.get('/tags'),
};

export const projectApi = {
  list: (params) => api.get('/projects', { params }),
  get: (projectId) => api.get(`/projects/${projectId}`),
  create: (data) => api.post('/projects', data),
  update: (projectId, data) => api.patch(`/projects/${projectId}`, data),
  delete: (projectId) => api.delete(`/projects/${projectId}`),
  vacancies: (projectId, params) => api.get(`/projects/${projectId}/vacancies`, { params }),
  createVacancy: (projectId, data) => api.post(`/projects/${projectId}/vacancies`, data),
  members: (projectId) => api.get(`/projects/${projectId}/members`),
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
  applications: (vacancyId) => api.get(`/vacancies/${vacancyId}/applications`),
  apply: (vacancyId, data = {}) => api.post(`/vacancies/${vacancyId}/applications`, data),
};

export const applicationApi = {
  mine: () => api.get('/applications/my'),
  result: (applicationId) => api.get(`/applications/${applicationId}/result`),
  decide: (applicationId, data) => api.put(`/applications/${applicationId}/decision`, data),
  assignInterview: (applicationId, interviewer) => (
    api.post(`/applications/${applicationId}/interview`, {
      interviewer_id: interviewer.user_id,
    })
  ),
};

export const interviewApi = {
  assigned: () => api.get('/interviews/assigned/my'),
  schedule: (interviewId, date) => api.put(`/interviews/${interviewId}/schedule`, { date }),
  complete: (interviewId) => api.put(`/interviews/${interviewId}/complete`, {}),
  cancel: (interviewId) => api.put(`/interviews/${interviewId}/cancel`, {}),
  result: (interviewId) => api.get(`/interviews/${interviewId}/result`),
  createResult: (interviewId, data) => api.post(`/interviews/${interviewId}/result`, data),
  updateResult: (interviewId, data) => api.put(`/interviews/${interviewId}/result`, data),
};

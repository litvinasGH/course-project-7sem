const adminService = require('../services/adminService');

async function getOverview(req, res) {
  const overview = await adminService.getOverview();
  res.json({ overview });
}

async function listUsers(req, res) {
  const result = await adminService.listUsers(req.query);
  res.json({ users: result.items, pagination: result.pagination });
}

async function getUser(req, res) {
  const result = await adminService.getUser(req.params.userId);
  res.json(result);
}

async function getUserActivity(req, res) {
  const activity = await adminService.getUserActivity(req.params.userId);
  res.json({ activity });
}

async function updateUserStatus(req, res) {
  const user = await adminService.updateUserStatus(
    req.user,
    req.params.userId,
    req.body.active,
    req.body.reason,
  );
  res.json({ user });
}

async function blockUser(req, res) {
  const user = await adminService.updateUserStatus(
    req.user,
    req.params.userId,
    false,
    req.body.reason,
  );
  res.json({ user });
}

async function unblockUser(req, res) {
  const user = await adminService.updateUserStatus(
    req.user,
    req.params.userId,
    true,
    req.body.reason,
  );
  res.json({ user });
}

async function updateUserRole(req, res) {
  const user = await adminService.updateUserRole(
    req.user,
    req.params.userId,
    req.body.role,
  );
  res.json({ user });
}

async function listProjects(req, res) {
  const result = await adminService.listProjects(req.query);
  res.json({ projects: result.items, pagination: result.pagination });
}

async function getProject(req, res) {
  const project = await adminService.getProject(req.params.projectId);
  res.json({ project });
}

async function moderateProject(req, res) {
  const project = await adminService.moderateProject(
    req.user,
    req.params.projectId,
    req.body.moderation_status,
    req.body.reason,
  );
  res.json({ project });
}

async function listVacancies(req, res) {
  const result = await adminService.listVacancies(req.query);
  res.json({ vacancies: result.items, pagination: result.pagination });
}

async function getVacancy(req, res) {
  const vacancy = await adminService.getVacancy(req.params.vacancyId);
  res.json({ vacancy });
}

async function moderateVacancy(req, res) {
  const vacancy = await adminService.moderateVacancy(
    req.user,
    req.params.vacancyId,
    req.body.moderation_status,
    req.body.reason,
  );
  res.json({ vacancy });
}

async function listTags(req, res) {
  const result = await adminService.listTags(req.query);
  res.json({ tags: result.items, pagination: result.pagination });
}

async function getTag(req, res) {
  const tag = await adminService.getTag(req.params.tagId);
  res.json({ tag });
}

async function createTag(req, res) {
  const tag = await adminService.createTag(req.user, req.body);
  res.status(201).json({ tag });
}

async function updateTag(req, res) {
  const tag = await adminService.updateTag(req.user, req.params.tagId, req.body);
  res.json({ tag });
}

async function setTagAvailability(req, res) {
  const tag = await adminService.setTagAvailability(
    req.user,
    req.params.tagId,
    req.body.is_active,
  );
  res.json({ tag });
}

module.exports = {
  getOverview,
  listUsers,
  getUser,
  getUserActivity,
  updateUserStatus,
  blockUser,
  unblockUser,
  updateUserRole,
  listProjects,
  getProject,
  moderateProject,
  listVacancies,
  getVacancy,
  moderateVacancy,
  listTags,
  getTag,
  createTag,
  updateTag,
  setTagAvailability,
};

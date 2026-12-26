const projectService = require('../services/projectService');

async function getProjects(req, res) {
  const result = await projectService.getProjects(req.user, req.query);
  res.json({ projects: result.items, pagination: result.pagination });
}

async function getProject(req, res) {
  const project = await projectService.getProject(req.params.projectId, req.user);
  res.json({ project });
}

async function createProject(req, res) {
  const project = await projectService.createProject(req.body, req.user.user_id);
  res.status(201).json({ project });
}

async function updateProject(req, res) {
  const project = await projectService.updateProject(req.params.projectId, req.body, req.user);
  res.json({ project });
}

async function deleteProject(req, res) {
  await projectService.deleteProject(req.params.projectId, req.user);
  res.status(204).send();
}

module.exports = {
  getProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
};

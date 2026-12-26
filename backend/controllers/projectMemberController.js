const projectMemberService = require('../services/projectMemberService');

async function getProjectMembers(req, res) {
  const result = await projectMemberService.getProjectMembers(
    req.params.projectId,
    req.user,
    req.query,
  );

  res.json({ members: result.items, pagination: result.pagination });
}

async function addProjectMember(req, res) {
  const member = await projectMemberService.addProjectMember(
    req.params.projectId,
    req.body,
    req.user,
  );

  res.status(201).json({ member });
}

async function removeProjectMember(req, res) {
  await projectMemberService.removeProjectMember(
    req.params.projectId,
    req.params.memberId,
    req.user,
  );

  res.status(204).send();
}

module.exports = {
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
};

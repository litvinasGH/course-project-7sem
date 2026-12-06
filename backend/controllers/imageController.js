const imageService = require('../services/imageService');

async function uploadAvatar(req, res) {
  const user = await imageService.updateUserAvatar(req.user, req.file);
  res.json({ user });
}

async function uploadProjectCover(req, res) {
  const project = await imageService.updateProjectCover(
    req.params.projectId,
    req.user,
    req.file,
  );
  res.json({ project });
}

module.exports = {
  uploadAvatar,
  uploadProjectCover,
};

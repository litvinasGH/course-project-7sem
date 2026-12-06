const prisma = require('../db');
const { formatProject, formatUser } = require('../utils/formatters');
const {
  assertProjectOwner,
  getProjectOrThrow,
} = require('../utils/authorization');
const {
  deleteStoredFile,
  toRelativePublicUrl,
} = require('../utils/uploads');
const logger = require('../utils/logger');

async function updateUserAvatar(user, file) {
  const avatarUrl = toRelativePublicUrl('avatars', file.filename);

  const updatedUser = await prisma.user.update({
    where: { user_id: user.user_id },
    data: { avatar_url: avatarUrl },
  });

  if (user.avatar_url && user.avatar_url !== avatarUrl) {
    deleteStoredFile(user.avatar_url);
  }

  logger.action('avatar_updated', { user_id: user.user_id });

  return formatUser(updatedUser);
}

async function updateProjectCover(projectId, user, file) {
  const project = await getProjectOrThrow(projectId);
  assertProjectOwner(project, user);

  const coverImageUrl = toRelativePublicUrl('covers', file.filename);

  const updatedProject = await prisma.project.update({
    where: { project_id: project.project_id },
    data: { cover_image_url: coverImageUrl },
    include: { owner: true },
  });

  if (project.cover_image_url && project.cover_image_url !== coverImageUrl) {
    deleteStoredFile(project.cover_image_url);
  }

  logger.action('project_cover_updated', {
    project_id: project.project_id,
    owner_id: user.user_id,
  });

  return formatProject(updatedProject);
}

module.exports = {
  updateUserAvatar,
  updateProjectCover,
};

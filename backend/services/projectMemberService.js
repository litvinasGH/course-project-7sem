const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatProjectMember } = require('../utils/formatters');
const {
  assertProjectOwner,
  assertProjectReadable,
  getProjectOrThrow,
} = require('../utils/authorization');
const {
  isGenericCandidateRole,
  isOwnerProjectManager,
} = require('../utils/projectMemberRoles');
const ratingService = require('./ratingService');
const { syncProjectMembers } = require('./projectMemberSyncService');
const { notifyProjectMemberAdded } = require('./emailNotificationService');
const {
  notifyProjectMemberAdded: createProjectMemberAddedNotification,
  notifyProjectMemberRemoved: createProjectMemberRemovedNotification,
} = require('./notificationService');
const { parseListQuery, buildPrismaOrderBy, buildPaginationMeta } = require('../utils/listQuery');
const logger = require('../utils/logger');

async function getProjectMembers(projectId, user, query = {}) {
  const project = await getProjectOrThrow(projectId);
  assertProjectReadable(project, user);

  await syncProjectMembers(projectId);

  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = { project_id: projectId };
  const orderBy = buildPrismaOrderBy(filters.sort, {
    name: 'role_in_project',
    title: 'role_in_project',
  }, 'id');

  const [members, total] = await Promise.all([
    prisma.projectMember.findMany({
      where,
      include: { user: true },
      orderBy,
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.projectMember.count({ where }),
  ]);

  const ratings = await ratingService.calculateUserRatings(
    members.map((member) => member.user).filter(Boolean),
  );
  const items = members.map((member) => formatProjectMember(
    member,
    member.user ? ratings.get(member.user_id) || null : null,
  ));

  return {
    items,
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, items.length),
  };
}

async function addProjectMember(projectId, data, user) {
  const project = await getProjectOrThrow(projectId);
  assertProjectOwner(project, user);

  const memberUser = await prisma.user.findUnique({
    where: { user_id: data.user_id },
  });

  if (!memberUser) {
    throw new AppError('User not found', 404);
  }

  if (memberUser.user_id === project.owner_id) {
    throw new AppError('Project owner is already a member of the project', 400);
  }

  if (isGenericCandidateRole(data.role_in_project)) {
    const existingMembers = await prisma.projectMember.findMany({
      where: {
        project_id: projectId,
        user_id: data.user_id,
      },
    });

    const hasSpecificRole = existingMembers.some(
      (member) => !isGenericCandidateRole(member.role_in_project),
    );

    if (hasSpecificRole) {
      throw new AppError('User already has a project role', 409);
    }
  }

  try {
    const member = await prisma.projectMember.create({
      data: {
        project_id: projectId,
        user_id: data.user_id,
        role_in_project: data.role_in_project,
      },
      include: { user: true },
    });

    logger.action('project_member_added', {
      project_id: projectId,
      user_id: data.user_id,
      role_in_project: data.role_in_project,
    });

    await notifyProjectMemberAdded({
      memberUser: member.user,
      project,
      roleInProject: data.role_in_project,
    });
    await createProjectMemberAddedNotification(prisma, {
      memberId: member.id,
      memberUserId: data.user_id,
      project,
      roleInProject: data.role_in_project,
    });

    const ratings = await ratingService.calculateUserRatings([member.user]);
    return formatProjectMember(member, ratings.get(member.user_id) || null);
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('This user already has this role on the project', 409);
    }

    throw err;
  }
}

async function removeProjectMember(projectId, memberId, user) {
  const project = await getProjectOrThrow(projectId);
  assertProjectOwner(project, user);

  const member = await prisma.projectMember.findFirst({
    where: {
      id: Number(memberId),
      project_id: projectId,
    },
  });

  if (!member) {
    throw new AppError('Project member not found', 404);
  }

  if (isOwnerProjectManager(member, project)) {
    throw new AppError('Cannot remove the project owner from the team', 400);
  }

  await prisma.$transaction([
    prisma.projectMemberDismissal.upsert({
      where: {
        project_id_user_id_role_in_project: {
          project_id: projectId,
          user_id: member.user_id,
          role_in_project: member.role_in_project,
        },
      },
      create: {
        project_id: projectId,
        user_id: member.user_id,
        role_in_project: member.role_in_project,
      },
      update: {},
    }),
    prisma.projectMember.delete({
      where: { id: member.id },
    }),
  ]);

  logger.action('project_member_removed', {
    project_id: projectId,
    member_id: member.id,
    user_id: member.user_id,
    role_in_project: member.role_in_project,
  });

  await createProjectMemberRemovedNotification(prisma, {
    memberId: member.id,
    memberUserId: member.user_id,
    project,
    roleInProject: member.role_in_project,
  });
}

module.exports = {
  getProjectMembers,
  addProjectMember,
  removeProjectMember,
};

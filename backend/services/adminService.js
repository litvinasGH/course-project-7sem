const prisma = require('../db');
const AppError = require('../utils/appError');
const {
  formatAdminUser,
  formatAdminTag,
  formatAdminProject,
  formatAdminVacancy,
} = require('../utils/formatters');
const {
  buildPrismaOrderBy,
  buildPaginationMeta,
} = require('../utils/listQuery');
const { normalizeTagSlug } = require('../utils/tags');
const logger = require('../utils/logger');

const DEFAULT_LIMIT = 20;
const DEFAULT_OFFSET = 0;

const adminProjectInclude = {
  owner: true,
  tags: { include: { tag: true } },
  vacancies: {
    where: { status: 'OPEN' },
    select: { vacancy_id: true },
  },
  moderatedBy: true,
  _count: { select: { vacancies: true } },
};

const adminVacancyInclude = {
  project: {
    include: {
      owner: true,
    },
  },
  tags: { include: { tag: true } },
  moderatedBy: true,
  _count: { select: { applications: true } },
};

const adminTagInclude = {
  _count: {
    select: {
      projectTags: true,
      vacancies: true,
    },
  },
};

function normalizeLimit(limit) {
  const parsed = Number(limit);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 100) : DEFAULT_LIMIT;
}

function normalizeOffset(offset) {
  const parsed = Number(offset);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_OFFSET;
}

async function runInTransaction(callback) {
  if (typeof prisma.$transaction === 'function') {
    return prisma.$transaction(callback);
  }

  return callback(prisma);
}

async function safeCount(delegate, where) {
  if (!delegate || typeof delegate.count !== 'function') {
    return 0;
  }

  return delegate.count({ where });
}

async function recordAdminAction(client, {
  adminUserId,
  action,
  entityType,
  entityId,
  metadata,
}) {
  const delegate = client?.adminActionLog;
  if (!delegate || typeof delegate.create !== 'function') {
    logger.warn('admin_action_log_unavailable', {
      action,
      entity_type: entityType,
      entity_id: entityId,
    });
    return null;
  }

  return delegate.create({
    data: {
      admin_user_id: adminUserId ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      metadata: metadata && Object.keys(metadata).length ? metadata : undefined,
    },
  });
}

async function getOverview() {
  const [
    totalUsers,
    activeUsers,
    blockedUsers,
    projects,
    vacancies,
    applications,
    interviews,
  ] = await Promise.all([
    safeCount(prisma.user, {}),
    safeCount(prisma.user, { is_active: true }),
    safeCount(prisma.user, { is_active: false }),
    safeCount(prisma.project, {}),
    safeCount(prisma.vacancy, {}),
    safeCount(prisma.application, {}),
    safeCount(prisma.interview, {}),
  ]);

  return {
    total_users: totalUsers,
    active_users: activeUsers,
    blocked_users: blockedUsers,
    projects,
    vacancies,
    applications,
    interviews,
  };
}

function buildUserWhere(params = {}) {
  const where = {};
  const q = String(params.q || '').trim();

  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { github_username: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (params.role) {
    where.role = params.role;
  }

  if (params.status === 'active') {
    where.is_active = true;
  } else if (params.status === 'blocked') {
    where.is_active = false;
  }

  return where;
}

async function listUsers(params = {}) {
  const limit = normalizeLimit(params.limit);
  const offset = normalizeOffset(params.offset);
  const where = buildUserWhere(params);
  const sort = params.sort || 'newest';
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: buildPrismaOrderBy(sort, {
        name: 'name',
        title: 'name',
      }, 'user_id'),
      skip: offset,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: users.map(formatAdminUser),
    pagination: buildPaginationMeta(total, limit, offset, users.length),
  };
}

async function findUserOrThrow(client, userId) {
  const user = await client.user.findUnique({
    where: { user_id: Number(userId) },
  });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return user;
}

async function getActivitySummary(userId) {
  const [applications, interviews, ownedProjects, projectMemberships, notifications, adminActions] = await Promise.all([
    safeCount(prisma.application, { user_id: Number(userId) }),
    safeCount(prisma.interview, { interviewer_id: Number(userId) }),
    safeCount(prisma.project, { owner_id: Number(userId) }),
    safeCount(prisma.projectMember, { user_id: Number(userId) }),
    safeCount(prisma.notification, { user_id: Number(userId) }),
    safeCount(prisma.adminActionLog, { admin_user_id: Number(userId) }),
  ]);

  return {
    applications_count: applications,
    interviews_count: interviews,
    owned_projects_count: ownedProjects,
    project_memberships_count: projectMemberships,
    notifications_count: notifications,
    admin_actions_count: adminActions,
  };
}

async function getUser(userId) {
  const user = await findUserOrThrow(prisma, userId);
  const activity = await getActivitySummary(user.user_id);

  return {
    user: formatAdminUser(user),
    activity,
  };
}

async function getUserActivity(userId) {
  const user = await findUserOrThrow(prisma, userId);
  return getActivitySummary(user.user_id);
}

async function countOtherActiveAdmins(client, userId) {
  return client.user.count({
    where: {
      role: 'ADMIN',
      is_active: true,
      user_id: { not: Number(userId) },
    },
  });
}

async function updateUserStatus(adminUser, userId, active, reason = null) {
  const result = await runInTransaction(async (tx) => {
    const target = await findUserOrThrow(tx, userId);
    const isCurrentlyActive = target.is_active !== false;

    if (active) {
      if (isCurrentlyActive) {
        return { user: target, changed: false };
      }

      const updated = await tx.user.update({
        where: { user_id: target.user_id },
        data: {
          is_active: true,
          blocked_at: null,
          blocked_reason: null,
        },
      });

      await recordAdminAction(tx, {
        adminUserId: adminUser.user_id,
        action: 'user_unblocked',
        entityType: 'user',
        entityId: target.user_id,
        metadata: { previous_reason: target.blocked_reason || null },
      });

      return { user: updated, changed: true };
    }

    if (target.user_id === adminUser.user_id) {
      throw new AppError('You cannot block your own account', 400);
    }

    if (!isCurrentlyActive) {
      return { user: target, changed: false };
    }

    if (target.role === 'ADMIN') {
      const otherAdmins = await countOtherActiveAdmins(tx, target.user_id);

      if (otherAdmins < 1) {
        throw new AppError('Cannot block the last active administrator', 409);
      }
    }

    const updated = await tx.user.update({
      where: { user_id: target.user_id },
      data: {
        is_active: false,
        blocked_at: new Date(),
        blocked_reason: reason || null,
      },
    });

    await recordAdminAction(tx, {
      adminUserId: adminUser.user_id,
      action: 'user_blocked',
      entityType: 'user',
      entityId: target.user_id,
      metadata: {
        reason: reason || null,
        role: String(target.role || '').toLowerCase(),
      },
    });

    return { user: updated, changed: true };
  });

  if (result.changed) {
    logger.action(active ? 'admin_user_unblocked' : 'admin_user_blocked', {
      admin_user_id: adminUser.user_id,
      target_user_id: Number(userId),
    });
  }

  return formatAdminUser(result.user);
}

async function updateUserRole(adminUser, userId, role) {
  const result = await runInTransaction(async (tx) => {
    const target = await findUserOrThrow(tx, userId);

    if (target.role === role) {
      return { user: target, changed: false };
    }

    const targetIsActive = target.is_active !== false;

    if (target.role === 'ADMIN' && role !== 'ADMIN' && targetIsActive) {
      const otherAdmins = await countOtherActiveAdmins(tx, target.user_id);

      if (otherAdmins < 1) {
        throw new AppError('Cannot demote the last active administrator', 409);
      }
    }

    const updated = await tx.user.update({
      where: { user_id: target.user_id },
      data: { role },
    });

    await recordAdminAction(tx, {
      adminUserId: adminUser.user_id,
      action: 'user_role_changed',
      entityType: 'user',
      entityId: target.user_id,
      metadata: {
        from_role: String(target.role || '').toLowerCase(),
        to_role: String(role || '').toLowerCase(),
      },
    });

    return { user: updated, changed: true };
  });

  if (result.changed) {
    logger.action('admin_user_role_changed', {
      admin_user_id: adminUser.user_id,
      target_user_id: Number(userId),
      role: String(role || '').toLowerCase(),
    });
  }

  return formatAdminUser(result.user);
}

function buildAdminProjectWhere(params = {}) {
  const where = {};
  const q = String(params.q || '').trim();

  if (params.moderation_status && params.moderation_status !== 'all') {
    where.moderation_status = params.moderation_status.toUpperCase();
  }

  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { owner: { name: { contains: q, mode: 'insensitive' } } },
      { owner: { email: { contains: q, mode: 'insensitive' } } },
    ];
  }

  return where;
}

async function listProjects(params = {}) {
  const limit = normalizeLimit(params.limit);
  const offset = normalizeOffset(params.offset);
  const where = buildAdminProjectWhere(params);
  const sort = params.sort || 'newest';
  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      include: adminProjectInclude,
      orderBy: buildPrismaOrderBy(sort, {
        name: 'name',
        title: 'name',
      }, 'project_id'),
      skip: offset,
      take: limit,
    }),
    prisma.project.count({ where }),
  ]);

  return {
    items: projects.map(formatAdminProject),
    pagination: buildPaginationMeta(total, limit, offset, projects.length),
  };
}

async function findProjectOrThrow(client, projectId) {
  const project = await client.project.findUnique({
    where: { project_id: Number(projectId) },
    include: adminProjectInclude,
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  return project;
}

async function getProject(projectId) {
  const project = await findProjectOrThrow(prisma, projectId);
  return formatAdminProject(project);
}

async function moderateProject(adminUser, projectId, moderationStatus, reason = null) {
  const result = await runInTransaction(async (tx) => {
    const project = await findProjectOrThrow(tx, projectId);
    const nextReason = moderationStatus === 'HIDDEN' ? (reason || null) : null;
    const currentReason = project.moderation_reason || null;

    if (project.moderation_status === moderationStatus && currentReason === nextReason) {
      return { project, changed: false };
    }

    const updated = await tx.project.update({
      where: { project_id: project.project_id },
      data: {
        moderation_status: moderationStatus,
        moderation_reason: nextReason,
        moderated_at: new Date(),
        moderated_by_id: adminUser.user_id,
      },
      include: adminProjectInclude,
    });

    await recordAdminAction(tx, {
      adminUserId: adminUser.user_id,
      action: moderationStatus === 'HIDDEN' ? 'project_hidden' : 'project_restored',
      entityType: 'project',
      entityId: project.project_id,
      metadata: {
        reason: nextReason,
        previous_status: String(project.moderation_status || '').toLowerCase(),
      },
    });

    return { project: updated, changed: true };
  });

  if (result.changed) {
    logger.action(moderationStatus === 'HIDDEN' ? 'admin_project_hidden' : 'admin_project_restored', {
      admin_user_id: adminUser.user_id,
      project_id: Number(projectId),
    });
  }

  return formatAdminProject(result.project);
}

function buildAdminVacancyWhere(params = {}) {
  const where = {};
  const q = String(params.q || '').trim();

  if (params.moderation_status && params.moderation_status !== 'all') {
    where.moderation_status = params.moderation_status.toUpperCase();
  }

  if (params.status) {
    where.status = params.status;
  }

  if (params.project_id) {
    where.project_id = Number(params.project_id);
  }

  if (q) {
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { requirements: { contains: q, mode: 'insensitive' } },
      { role_position: { contains: q, mode: 'insensitive' } },
      { project: { name: { contains: q, mode: 'insensitive' } } },
      { project: { owner: { name: { contains: q, mode: 'insensitive' } } } },
    ];
  }

  return where;
}

async function listVacancies(params = {}) {
  const limit = normalizeLimit(params.limit);
  const offset = normalizeOffset(params.offset);
  const where = buildAdminVacancyWhere(params);
  const sort = params.sort || 'newest';
  const [vacancies, total] = await Promise.all([
    prisma.vacancy.findMany({
      where,
      include: adminVacancyInclude,
      orderBy: buildPrismaOrderBy(sort, {
        name: 'title',
        title: 'title',
      }, 'vacancy_id'),
      skip: offset,
      take: limit,
    }),
    prisma.vacancy.count({ where }),
  ]);

  return {
    items: vacancies.map(formatAdminVacancy),
    pagination: buildPaginationMeta(total, limit, offset, vacancies.length),
  };
}

async function findVacancyOrThrow(client, vacancyId) {
  const vacancy = await client.vacancy.findUnique({
    where: { vacancy_id: Number(vacancyId) },
    include: adminVacancyInclude,
  });

  if (!vacancy) {
    throw new AppError('Vacancy not found', 404);
  }

  return vacancy;
}

async function getVacancy(vacancyId) {
  const vacancy = await findVacancyOrThrow(prisma, vacancyId);
  return formatAdminVacancy(vacancy);
}

async function moderateVacancy(adminUser, vacancyId, moderationStatus, reason = null) {
  const result = await runInTransaction(async (tx) => {
    const vacancy = await findVacancyOrThrow(tx, vacancyId);
    const nextReason = moderationStatus === 'HIDDEN' ? (reason || null) : null;
    const currentReason = vacancy.moderation_reason || null;

    if (vacancy.moderation_status === moderationStatus && currentReason === nextReason) {
      return { vacancy, changed: false };
    }

    const updated = await tx.vacancy.update({
      where: { vacancy_id: vacancy.vacancy_id },
      data: {
        moderation_status: moderationStatus,
        moderation_reason: nextReason,
        moderated_at: new Date(),
        moderated_by_id: adminUser.user_id,
      },
      include: adminVacancyInclude,
    });

    await recordAdminAction(tx, {
      adminUserId: adminUser.user_id,
      action: moderationStatus === 'HIDDEN' ? 'vacancy_hidden' : 'vacancy_restored',
      entityType: 'vacancy',
      entityId: vacancy.vacancy_id,
      metadata: {
        reason: nextReason,
        previous_status: String(vacancy.moderation_status || '').toLowerCase(),
      },
    });

    return { vacancy: updated, changed: true };
  });

  if (result.changed) {
    logger.action(moderationStatus === 'HIDDEN' ? 'admin_vacancy_hidden' : 'admin_vacancy_restored', {
      admin_user_id: adminUser.user_id,
      vacancy_id: Number(vacancyId),
    });
  }

  return formatAdminVacancy(result.vacancy);
}

function buildAdminTagWhere(params = {}) {
  const where = {};
  const q = String(params.q || '').trim();

  if (q) {
    where.OR = [
      { display_name: { contains: q, mode: 'insensitive' } },
      { name: { contains: q, mode: 'insensitive' } },
      { slug: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (params.availability === 'active') {
    where.is_active = true;
  } else if (params.availability === 'inactive') {
    where.is_active = false;
  }

  return where;
}

async function listTags(params = {}) {
  const limit = normalizeLimit(params.limit);
  const offset = normalizeOffset(params.offset);
  const where = buildAdminTagWhere(params);
  const sort = params.sort || 'newest';
  const [tags, total] = await Promise.all([
    prisma.tag.findMany({
      where,
      include: adminTagInclude,
      orderBy: buildPrismaOrderBy(sort, {
        name: 'display_name',
        title: 'display_name',
      }, 'tag_id'),
      skip: offset,
      take: limit,
    }),
    prisma.tag.count({ where }),
  ]);

  return {
    items: tags.map(formatAdminTag),
    pagination: buildPaginationMeta(total, limit, offset, tags.length),
  };
}

async function findTagOrThrow(client, tagId) {
  const tag = await client.tag.findUnique({
    where: { tag_id: Number(tagId) },
    include: adminTagInclude,
  });

  if (!tag) {
    throw new AppError('Tag not found', 404);
  }

  return tag;
}

async function getTag(tagId) {
  const tag = await findTagOrThrow(prisma, tagId);
  return formatAdminTag(tag);
}

async function createTag(adminUser, data) {
  const displayName = data.display_name;
  const slug = data.slug || normalizeTagSlug(displayName);

  if (!displayName || !slug) {
    throw new AppError('Validation failed', 400, ['tag name is required']);
  }

  try {
    const result = await runInTransaction(async (tx) => {
      const existing = await tx.tag.findFirst({
        where: {
          OR: [
            { slug },
            { name: slug },
          ],
        },
      });

      if (existing) {
        throw new AppError('Tag with this name already exists', 409);
      }

      const created = await tx.tag.create({
        data: {
          name: slug,
          slug,
          display_name: displayName,
          is_active: true,
        },
        include: adminTagInclude,
      });

      await recordAdminAction(tx, {
        adminUserId: adminUser.user_id,
        action: 'tag_created',
        entityType: 'tag',
        entityId: created.tag_id,
        metadata: {
          slug,
          display_name: displayName,
        },
      });

      return created;
    });

    logger.action('admin_tag_created', {
      admin_user_id: adminUser.user_id,
      tag_id: result.tag_id,
    });

    return formatAdminTag(result);
  } catch (err) {
    if (err?.code === 'P2002') {
      throw new AppError('Tag with this name already exists', 409);
    }

    throw err;
  }
}

async function updateTag(adminUser, tagId, data) {
  try {
    const result = await runInTransaction(async (tx) => {
      const tag = await findTagOrThrow(tx, tagId);
      const updateData = {};

      if (data.display_name !== undefined && data.display_name !== tag.display_name) {
        const derivedSlug = normalizeTagSlug(data.display_name);
        const duplicate = await tx.tag.findFirst({
          where: {
            tag_id: { not: tag.tag_id },
            OR: [
              { display_name: { equals: data.display_name, mode: 'insensitive' } },
              { slug: derivedSlug },
              { name: derivedSlug },
            ],
          },
        });

        if (duplicate) {
          throw new AppError('Tag with this name already exists', 409);
        }

        updateData.display_name = data.display_name;
      }

      if (data.is_active !== undefined && data.is_active !== tag.is_active) {
        updateData.is_active = data.is_active;
      }

      if (!Object.keys(updateData).length) {
        return { tag, changed: false };
      }

      const updated = await tx.tag.update({
        where: { tag_id: tag.tag_id },
        data: updateData,
        include: adminTagInclude,
      });

      await recordAdminAction(tx, {
        adminUserId: adminUser.user_id,
        action: updateData.display_name !== undefined
          ? 'tag_updated'
          : 'tag_availability_changed',
        entityType: 'tag',
        entityId: tag.tag_id,
        metadata: {
          ...(updateData.display_name !== undefined
            ? {
              previous_display_name: tag.display_name,
              display_name: updateData.display_name,
            }
            : {}),
          ...(updateData.is_active !== undefined
            ? {
              previous_is_active: tag.is_active,
              is_active: updateData.is_active,
            }
            : {}),
        },
      });

      return { tag: updated, changed: true };
    });

    if (result.changed) {
      logger.action('admin_tag_updated', {
        admin_user_id: adminUser.user_id,
        tag_id: Number(tagId),
      });
    }

    return formatAdminTag(result.tag);
  } catch (err) {
    if (err?.code === 'P2002') {
      throw new AppError('Tag with this name already exists', 409);
    }

    throw err;
  }
}

async function setTagAvailability(adminUser, tagId, isActive) {
  return updateTag(adminUser, tagId, { is_active: isActive });
}

module.exports = {
  recordAdminAction,
  getOverview,
  listUsers,
  getUser,
  getUserActivity,
  updateUserStatus,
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

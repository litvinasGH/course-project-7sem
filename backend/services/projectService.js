const prisma = require('../db');
const { formatProject } = require('../utils/formatters');
const { assertProjectCatalogAccess, assertProjectReadable, assertProjectOwner, getProjectOrThrow } = require('../utils/authorization');
const {
  parseListQuery,
  buildPrismaOrderBy,
  buildPaginationMeta,
} = require('../utils/listQuery');
const { deleteStoredFile } = require('../utils/uploads');
const { syncProjectTags } = require('./tagService');
const logger = require('../utils/logger');

const projectInclude = {
  owner: true,
  tags: { include: { tag: true } },
  vacancies: {
    where: { status: 'OPEN', moderation_status: 'VISIBLE' },
    select: { vacancy_id: true },
  },
};

async function getProjects(user, query = {}) {
  assertProjectCatalogAccess(user);

  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = user.role === 'PROJECT_MANAGER'
    ? { owner_id: user.user_id, moderation_status: 'VISIBLE' }
    : { moderation_status: 'VISIBLE' };

  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q, mode: 'insensitive' } },
      { description: { contains: filters.q, mode: 'insensitive' } },
    ];
  }

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      include: {
        owner: true,
        tags: { include: { tag: true } },
        vacancies: {
          where: { status: 'OPEN', moderation_status: 'VISIBLE' },
          select: { vacancy_id: true },
        },
      },
      orderBy: buildPrismaOrderBy(filters.sort, {
        name: 'name',
        title: 'name',
      }, 'project_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.project.count({ where }),
  ]);

  return {
    items: projects.map(formatProject),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, projects.length),
  };
}

async function getProject(projectId, user) {
  const project = await getProjectOrThrow(projectId);
  assertProjectReadable(project, user);

  const projectWithMeta = await prisma.project.findUnique({
    where: { project_id: project.project_id },
    include: projectInclude,
  });

  return formatProject(projectWithMeta);
}

async function updateProject(projectId, data, user) {
  const project = await getProjectOrThrow(projectId);
  assertProjectOwner(project, user);

  const updateData = {};

  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;

  if (Object.keys(updateData).length) {
    await prisma.project.update({
      where: { project_id: project.project_id },
      data: updateData,
    });
  }

  if (data.tags !== undefined) {
    await syncProjectTags(project.project_id, data.tags);
  }

  const updated = await prisma.project.findUnique({
    where: { project_id: project.project_id },
    include: projectInclude,
  });

  logger.action('project_updated', {
    project_id: project.project_id,
    owner_id: user.user_id,
  });

  return formatProject(updated);
}

async function createProject(data, ownerId) {
  const project = await prisma.project.create({
    data: {
      name: data.name,
      description: data.description,
      owner_id: ownerId,
    },
    include: {
      owner: true,
    },
  });

  logger.action('project_created', {
    project_id: project.project_id,
    owner_id: ownerId,
  });

  return formatProject(project);
}

async function deleteProject(projectId, user) {
  const project = await getProjectOrThrow(projectId);
  assertProjectOwner(project, user);

  if (project.cover_image_url) {
    deleteStoredFile(project.cover_image_url);
  }

  await prisma.project.delete({
    where: { project_id: project.project_id },
  });

  logger.action('project_deleted', {
    project_id: project.project_id,
    owner_id: user.user_id,
  });
}

module.exports = {
  getProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
};

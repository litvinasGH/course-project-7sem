const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatVacancy } = require('../utils/formatters');
const {
  assertProjectReadable,
  assertVacancyManageable,
  assertVacancyReadable,
  assertProjectCatalogAccess,
  getProjectOrThrow,
} = require('../utils/authorization');
const {
  parseListQuery,
  buildPrismaOrderBy,
  buildPaginationMeta,
} = require('../utils/listQuery');
const { syncVacancyTags } = require('./tagService');
const logger = require('../utils/logger');

const vacancyInclude = {
  project: {
    include: {
      owner: true,
      tags: { include: { tag: true } },
    },
  },
  tags: {
    include: {
      tag: true,
    },
  },
};

function buildVacancyData(data) {
  const payload = {};

  if (data.title !== undefined) payload.title = data.title;
  if (data.description !== undefined) payload.description = data.description;
  if (data.requirements !== undefined) payload.requirements = data.requirements;
  if (data.role_position !== undefined) payload.role_position = data.role_position;
  if (data.status !== undefined) payload.status = data.status;
  if (data.contact_email !== undefined) payload.contact_email = data.contact_email;
  if (data.contact_phone !== undefined) payload.contact_phone = data.contact_phone;
  if (data.contact_telegram !== undefined) payload.contact_telegram = data.contact_telegram;
  if (data.contact_other !== undefined) payload.contact_other = data.contact_other;

  return payload;
}

function buildTagFilter(tags) {
  return {
    some: {
      tag: {
        slug: { in: tags },
      },
    },
  };
}

function buildVacancySearchWhere(filters, user) {
  const where = {
    moderation_status: 'VISIBLE',
  };
  const projectFilter = { moderation_status: 'VISIBLE' };

  if (user.role === 'PROJECT_MANAGER') {
    projectFilter.owner_id = user.user_id;
  }

  where.project = projectFilter;

  if (filters.projectId) {
    where.project_id = filters.projectId;
  }

  if (filters.status) {
    where.status = filters.status;
  } else if (user.role === 'CANDIDATE') {
    where.status = 'OPEN';
  }

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: 'insensitive' } },
      { description: { contains: filters.q, mode: 'insensitive' } },
      { requirements: { contains: filters.q, mode: 'insensitive' } },
      { role_position: { contains: filters.q, mode: 'insensitive' } },
      { project: { name: { contains: filters.q, mode: 'insensitive' } } },
    ];
  }

  if (filters.tags.length) {
    where.tags = buildTagFilter(filters.tags);
  }

  return where;
}

async function searchVacancies(query, user) {
  assertProjectCatalogAccess(user);

  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = buildVacancySearchWhere(filters, user);
  const [vacancies, total] = await Promise.all([
    prisma.vacancy.findMany({
      where,
      include: vacancyInclude,
      orderBy: buildPrismaOrderBy(filters.sort, {
        title: 'title',
        name: 'title',
      }, 'vacancy_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.vacancy.count({ where }),
  ]);

  return {
    items: vacancies.map(formatVacancy),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, vacancies.length),
  };
}

async function getProjectVacancies(projectId, user, query = {}) {
  const project = await getProjectOrThrow(projectId);
  assertProjectReadable(project, user);

  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = {
    project_id: projectId,
    moderation_status: 'VISIBLE',
  };

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: 'insensitive' } },
      { description: { contains: filters.q, mode: 'insensitive' } },
      { requirements: { contains: filters.q, mode: 'insensitive' } },
      { role_position: { contains: filters.q, mode: 'insensitive' } },
    ];
  }

  if (filters.tags.length) {
    where.tags = buildTagFilter(filters.tags);
  }

  const [vacancies, total] = await Promise.all([
    prisma.vacancy.findMany({
      where,
      include: vacancyInclude,
      orderBy: buildPrismaOrderBy(filters.sort, {
        title: 'title',
        name: 'title',
      }, 'vacancy_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.vacancy.count({ where }),
  ]);

  return {
    items: vacancies.map(formatVacancy),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, vacancies.length),
  };
}

async function getVacancy(vacancyId, user) {
  const vacancy = await prisma.vacancy.findUnique({
    where: { vacancy_id: Number(vacancyId) },
    include: vacancyInclude,
  });

  if (!vacancy) {
    throw new AppError('Vacancy not found', 404);
  }

  assertVacancyReadable({ ...vacancy, project: vacancy.project }, user);
  return formatVacancy(vacancy);
}

async function createVacancy(projectId, data, user) {
  const project = await getProjectOrThrow(projectId);
  assertVacancyManageable({ project }, user);

  const vacancy = await prisma.vacancy.create({
    data: {
      ...buildVacancyData(data),
      project_id: projectId,
    },
    include: vacancyInclude,
  });

  await syncVacancyTags(vacancy.vacancy_id, data.tags);

  const vacancyWithTags = await prisma.vacancy.findUnique({
    where: { vacancy_id: vacancy.vacancy_id },
    include: vacancyInclude,
  });

  logger.action('vacancy_created', {
    vacancy_id: vacancy.vacancy_id,
    project_id: projectId,
    status: vacancy.status,
  });

  return formatVacancy(vacancyWithTags);
}

async function updateVacancy(vacancyId, data, user) {
  const vacancy = await prisma.vacancy.findUnique({
    where: { vacancy_id: Number(vacancyId) },
    include: { project: { include: { owner: true } } },
  });

  if (!vacancy) {
    throw new AppError('Vacancy not found', 404);
  }

  assertVacancyManageable(vacancy, user);

  const updateData = buildVacancyData(data);

  if (Object.keys(updateData).length) {
    await prisma.vacancy.update({
      where: { vacancy_id: vacancy.vacancy_id },
      data: updateData,
    });
  }

  if (data.tags !== undefined) {
    await syncVacancyTags(vacancy.vacancy_id, data.tags);
  }

  const updated = await prisma.vacancy.findUnique({
    where: { vacancy_id: vacancy.vacancy_id },
    include: vacancyInclude,
  });

  logger.action('vacancy_updated', {
    vacancy_id: vacancy.vacancy_id,
    project_id: vacancy.project_id,
  });

  return formatVacancy(updated);
}

async function deleteVacancy(vacancyId, user) {
  const vacancy = await prisma.vacancy.findUnique({
    where: { vacancy_id: Number(vacancyId) },
    include: { project: { include: { owner: true } } },
  });

  if (!vacancy) {
    throw new AppError('Vacancy not found', 404);
  }

  assertVacancyManageable(vacancy, user);

  await prisma.vacancy.delete({
    where: { vacancy_id: vacancy.vacancy_id },
  });

  logger.action('vacancy_deleted', {
    vacancy_id: vacancy.vacancy_id,
    project_id: vacancy.project_id,
  });
}

module.exports = {
  searchVacancies,
  getProjectVacancies,
  getVacancy,
  createVacancy,
  updateVacancy,
  deleteVacancy,
};

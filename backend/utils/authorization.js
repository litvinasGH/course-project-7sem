const prisma = require('../db');
const AppError = require('./appError');

async function getProjectOrThrow(projectId) {
  const project = await prisma.project.findUnique({
    where: { project_id: Number(projectId) },
    include: { owner: true },
  });

  if (!project) {
    throw new AppError('Project not found', 404);
  }

  return project;
}

async function getVacancyWithProjectOrThrow(vacancyId) {
  const vacancy = await prisma.vacancy.findUnique({
    where: { vacancy_id: Number(vacancyId) },
    include: {
      project: {
        include: { owner: true },
      },
    },
  });

  if (!vacancy) {
    throw new AppError('Vacancy not found', 404);
  }

  return vacancy;
}

function assertProjectOwner(project, user) {
  if (project.owner_id !== user.user_id) {
    throw new AppError('You do not have access to this project', 403);
  }
}

function assertProjectManager(user) {
  if (user.role !== 'PROJECT_MANAGER') {
    throw new AppError('Forbidden', 403);
  }
}

function assertProjectCatalogAccess(user) {
  if (user.role === 'INTERVIEWER') {
    throw new AppError('Interviewers can only access assigned interviews', 403);
  }
}

function assertProjectReadable(project, user) {
  assertProjectCatalogAccess(user);

  if (user.role === 'PROJECT_MANAGER') {
    assertProjectOwner(project, user);
  }
}

function assertVacancyReadable(vacancy, user) {
  assertProjectReadable(vacancy.project, user);
}

function assertVacancyManageable(vacancy, user) {
  assertProjectManager(user);
  assertProjectOwner(vacancy.project, user);
}

module.exports = {
  getProjectOrThrow,
  getVacancyWithProjectOrThrow,
  assertProjectOwner,
  assertProjectManager,
  assertProjectCatalogAccess,
  assertProjectReadable,
  assertVacancyReadable,
  assertVacancyManageable,
};

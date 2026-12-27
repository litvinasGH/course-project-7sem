const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatApplication } = require('../utils/formatters');
const { assertVacancyManageable, assertVacancyReadable, getVacancyWithProjectOrThrow } = require('../utils/authorization');
const { hasAtLeastOneContact, buildContactUpdateData } = require('../utils/contacts');
const {
  getActiveInterview,
  getLatestCompletedInterview,
} = require('../utils/interviewHelpers');
const { syncProjectMembers } = require('./projectMemberSyncService');
const { notifyNewApplication, notifyApplicationDecision } = require('./emailNotificationService');
const {
  notifyApplicationSubmitted,
  notifyApplicationDecision: createApplicationDecisionNotification,
  notifyApplicationWithdrawn,
} = require('./notificationService');
const { recordApplicationEvent } = require('./applicationHistoryService');
const { parseListQuery, buildPrismaOrderBy, buildPaginationMeta } = require('../utils/listQuery');
const logger = require('../utils/logger');

const applicationInclude = {
  vacancy: {
    include: {
      project: true,
      tags: {
        include: {
          tag: true,
        },
      },
    },
  },
  user: true,
  interviews: {
    include: {
      interviewer: true,
      result: true,
    },
    orderBy: { round_number: 'asc' },
  },
  events: {
    include: { actor: true },
    orderBy: [{ created_at: 'asc' }, { event_id: 'asc' }],
  },
};

async function applyContactUpdates(user, contactData) {
  const updateData = buildContactUpdateData(contactData);

  if (!Object.keys(updateData).length) {
    return user;
  }

  return prisma.user.update({
    where: { user_id: user.user_id },
    data: updateData,
  });
}

async function applyToVacancy(vacancyId, user, contactData = {}) {
  const vacancy = await getVacancyWithProjectOrThrow(vacancyId);
  assertVacancyReadable(vacancy, user);

  if (vacancy.status !== 'OPEN') {
    throw new AppError('Cannot apply to a non-open vacancy', 400);
  }

  const updatedUser = await applyContactUpdates(user, contactData);

  if (!hasAtLeastOneContact(updatedUser)) {
    throw new AppError('At least one contact method is required to apply', 400);
  }

  try {
    const application = await prisma.$transaction(async (tx) => {
      const created = await tx.application.create({
        data: {
          user_id: updatedUser.user_id,
          vacancy_id: vacancyId,
          status: 'SUBMITTED',
        },
        include: applicationInclude,
      });
      await recordApplicationEvent({
        applicationId: created.application_id,
        actorUserId: updatedUser.user_id,
        type: 'application_submitted',
        toStatus: 'SUBMITTED',
      }, tx);
      await notifyApplicationSubmitted(tx, {
        application: created,
        vacancy,
        candidate: updatedUser,
      });
      return created;
    });

    logger.action('application_created', {
      application_id: application.application_id,
      user_id: updatedUser.user_id,
      vacancy_id: vacancyId,
    });

    const owner = vacancy.project?.owner;
    if (owner) {
      await notifyNewApplication({
        projectOwner: owner,
        candidate: updatedUser,
        vacancy,
      });
    }

    return formatApplication(application, { includeCandidatePrivate: true });
  } catch (err) {
    if (err.code === 'P2002') {
      logger.warn('application_create_failed', {
        user_id: updatedUser.user_id,
        vacancy_id: vacancyId,
        reason: 'duplicate_application',
      });

      throw new AppError('User has already applied to this vacancy', 409);
    }

    throw err;
  }
}

async function getMyApplications(userId, query = {}) {
  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = { user_id: userId };
  const [applications, total] = await Promise.all([
    prisma.application.findMany({
      where,
      include: applicationInclude,
      orderBy: buildPrismaOrderBy(filters.sort, {
        name: 'application_id',
        title: 'application_id',
      }, 'application_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.application.count({ where }),
  ]);

  return {
    items: applications.map((application) => formatApplication(application, {
      includeContacts: true,
      includeCandidatePrivate: true,
    })),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, applications.length),
  };
}

async function getVacancyApplications(vacancyId, user, query = {}) {
  const vacancy = await getVacancyWithProjectOrThrow(vacancyId);
  assertVacancyManageable(vacancy, user);

  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = { vacancy_id: vacancyId };
  const [applications, total] = await Promise.all([
    prisma.application.findMany({
      where,
      include: applicationInclude,
      orderBy: buildPrismaOrderBy(filters.sort, {
        name: 'application_id',
        title: 'application_id',
      }, 'application_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.application.count({ where }),
  ]);

  return {
    items: applications.map((application) => formatApplication(application, {
      includeContacts: true,
      includeCandidatePrivate: true,
    })),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, applications.length),
  };
}

async function makeDecision(applicationId, data, projectManager) {
  const application = await prisma.application.findUnique({
    where: { application_id: applicationId },
    include: applicationInclude,
  });

  if (!application) {
    throw new AppError('Application not found', 404);
  }

  if (application.vacancy.project.owner_id !== projectManager.user_id) {
    throw new AppError('Only the project owner can make this decision', 403);
  }

  if (application.decision_at || application.status === 'ACCEPTED' || application.status === 'REJECTED') {
    throw new AppError('Decision has already been made', 400);
  }

  const completedInterview = getLatestCompletedInterview(application.interviews);

  if (!completedInterview) {
    throw new AppError('Interview must be completed before final decision', 400);
  }

  if (!completedInterview.result) {
    throw new AppError('Interview result is required before final decision', 400);
  }

  if (getActiveInterview(application.interviews)) {
    throw new AppError('Finish or cancel the active interview before making a decision', 400);
  }

  if (data.status === 'ADDITIONAL_INTERVIEW_REQUIRED') {
    const updatedApplication = await prisma.$transaction(async (tx) => {
      const updated = await tx.application.update({
        where: { application_id: applicationId },
        data: {
          status: 'ADDITIONAL_INTERVIEW_REQUIRED',
          decision_comment: data.comment,
          decision_by: null,
          decision_at: null,
        },
        include: applicationInclude,
      });
      await recordApplicationEvent({
        applicationId,
        actorUserId: projectManager.user_id,
        type: 'additional_interview_requested',
        fromStatus: application.status,
        toStatus: 'ADDITIONAL_INTERVIEW_REQUIRED',
      }, tx);
      await createApplicationDecisionNotification(tx, {
        application: updated,
        vacancy: updated.vacancy,
        candidate: updated.user,
        status: updated.status,
        comment: updated.decision_comment,
      });
      return updated;
    });

    logger.action('application_additional_interview_requested', {
      application_id: applicationId,
      decision_by: projectManager.user_id,
    });

    await notifyApplicationDecision({
      candidate: updatedApplication.user,
      vacancy: updatedApplication.vacancy,
      status: 'ADDITIONAL_INTERVIEW_REQUIRED',
      comment: updatedApplication.decision_comment,
    });

    return formatApplication(updatedApplication, { includeContacts: true, includeCandidatePrivate: true });
  }

  const updatedApplication = await prisma.$transaction(async (tx) => {
    const updated = await tx.application.update({
      where: { application_id: applicationId },
      data: {
        status: data.status,
        decision_by: projectManager.user_id,
        decision_comment: data.comment,
        decision_at: new Date(),
      },
      include: applicationInclude,
    });
    await recordApplicationEvent({
      applicationId,
      actorUserId: projectManager.user_id,
      type: 'application_decision',
      fromStatus: application.status,
      toStatus: data.status,
      details: data.comment ? { comment: data.comment } : undefined,
    }, tx);
    await createApplicationDecisionNotification(tx, {
      application: updated,
      vacancy: updated.vacancy,
      candidate: updated.user,
      status: updated.status,
      comment: updated.decision_comment,
    });
    return updated;
  });

  if (data.status === 'ACCEPTED') {
    const projectId = application.vacancy.project.project_id;

    await prisma.projectMemberDismissal.deleteMany({
      where: {
        project_id: projectId,
        user_id: application.user_id,
        role_in_project: application.vacancy.title,
      },
    });

    await syncProjectMembers(projectId);
  }

  logger.action('application_decision_made', {
    application_id: applicationId,
    status: updatedApplication.status,
    decision_by: projectManager.user_id,
  });

  await notifyApplicationDecision({
    candidate: updatedApplication.user,
    vacancy: updatedApplication.vacancy,
    status: updatedApplication.status,
    comment: updatedApplication.decision_comment,
  });

  return formatApplication(updatedApplication, { includeContacts: true, includeCandidatePrivate: true });
}

async function withdrawApplication(applicationId, user) {
  const application = await prisma.application.findUnique({
    where: { application_id: applicationId },
    include: {
      interviews: true,
      user: true,
      vacancy: {
        include: {
          project: {
            include: {
              owner: true,
            },
          },
        },
      },
    },
  });

  if (!application) {
    throw new AppError('Application not found', 404);
  }

  if (application.user_id !== user.user_id) {
    throw new AppError('Candidate can withdraw only own application', 403);
  }

  if (['ACCEPTED', 'REJECTED', 'WITHDRAWN'].includes(application.status)) {
    throw new AppError('A final application cannot be withdrawn', 400);
  }

  await prisma.$transaction(async (tx) => {
    await tx.interview.updateMany({
      where: {
        application_id: applicationId,
        status: { in: ['ASSIGNED', 'SCHEDULED', 'AWAITING_EVALUATION'] },
      },
      data: { status: 'CANCELED' },
    });
    await tx.application.update({
      where: { application_id: applicationId },
      data: {
        status: 'WITHDRAWN',
        decision_by: null,
        decision_at: null,
        decision_comment: null,
      },
    });
    await recordApplicationEvent({
      applicationId,
      actorUserId: user.user_id,
      type: 'application_withdrawn',
      fromStatus: application.status,
      toStatus: 'WITHDRAWN',
    }, tx);
    await notifyApplicationWithdrawn(tx, {
      application,
      vacancy: application.vacancy,
      candidate: application.user || user,
    });
  });

  const withdrawn = await prisma.application.findUnique({
    where: { application_id: applicationId },
    include: applicationInclude,
  });

  logger.action('application_withdrawn', {
    application_id: applicationId,
    user_id: user.user_id,
  });

  return formatApplication(withdrawn, {
    includeContacts: true,
    includeCandidatePrivate: true,
  });
}

module.exports = {
  applyToVacancy,
  getMyApplications,
  getVacancyApplications,
  makeDecision,
  withdrawApplication,
};

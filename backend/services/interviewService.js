const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatInterview } = require('../utils/formatters');
const { assertProjectOwner } = require('../utils/authorization');
const {
  canAssignInterview,
  getNextRoundNumber,
  hasInterviewBeenConducted,
  isInterviewEvaluationPending,
  isInterviewFinalized,
} = require('../utils/interviewHelpers');
const { syncProjectMembers, MEMBER_ROLE_INTERVIEWER } = require('./projectMemberSyncService');
const {
  notifyInterviewAssigned,
  notifyInterviewScheduled,
} = require('./emailNotificationService');
const {
  notifyInterviewAssigned: createInterviewAssignedNotification,
  notifyInterviewScheduled: createInterviewScheduledNotification,
  notifyInterviewCompleted: createInterviewCompletedNotification,
  notifyInterviewCanceled: createInterviewCanceledNotification,
} = require('./notificationService');
const { parseListQuery, buildPrismaOrderBy, buildPaginationMeta } = require('../utils/listQuery');
const { recordApplicationEvent } = require('./applicationHistoryService');
const logger = require('../utils/logger');

const FINAL_APPLICATION_STATUSES = new Set(['ACCEPTED', 'REJECTED', 'WITHDRAWN']);

const interviewInclude = {
  application: {
    include: {
      user: true,
      vacancy: {
        include: {
          project: true,
        },
      },
    },
  },
  interviewer: true,
  result: true,
};

function ensureProjectOwner(application, user) {
  assertProjectOwner(application.vacancy.project, user);
}

function ensureAssignedInterviewer(interview, user) {
  if (interview.interviewer_id !== user.user_id) {
    throw new AppError('Only the assigned interviewer can manage this interview', 403);
  }
}

function ensureInterviewCanBeChanged(interview) {
  if (interview.status === 'CANCELED') {
    throw new AppError('Canceled interview cannot be changed', 400);
  }

  if (isInterviewFinalized(interview.status)) {
    throw new AppError('Completed interview cannot be changed', 400);
  }

  if (isInterviewEvaluationPending(interview.status)) {
    throw new AppError('Completed interview cannot be changed', 400);
  }
}

async function findInterview(interviewId) {
  const interview = await prisma.interview.findUnique({
    where: { interview_id: interviewId },
    include: interviewInclude,
  });

  if (!interview) {
    throw new AppError('Interview not found', 404);
  }

  return interview;
}

async function assignInterviewer(applicationId, interviewerId, projectManager) {
  const application = await prisma.application.findUnique({
    where: { application_id: applicationId },
    include: {
      interviews: {
        orderBy: { round_number: 'asc' },
      },
      vacancy: {
        include: {
          project: true,
        },
      },
    },
  });

  if (!application) {
    throw new AppError('Application not found', 404);
  }

  ensureProjectOwner(application, projectManager);

  if (FINAL_APPLICATION_STATUSES.has(application.status)) {
    throw new AppError('Cannot assign interview for a final application', 400);
  }

  if (!canAssignInterview(application)) {
    throw new AppError('Cannot assign a new interview round for this application', 400);
  }

  const interviewer = await prisma.user.findUnique({
    where: { user_id: interviewerId },
  });

  if (!interviewer) {
    throw new AppError('Interviewer not found', 404);
  }

  if (interviewer.role !== 'INTERVIEWER') {
    throw new AppError('Selected user is not an interviewer', 400);
  }

  const roundNumber = getNextRoundNumber(application.interviews);

  try {
    const interview = await prisma.$transaction(async (tx) => {
      await tx.application.update({
        where: { application_id: applicationId },
        data: { status: 'INTERVIEW_ASSIGNED' },
      });

      const created = await tx.interview.create({
        data: {
          application_id: applicationId,
          interviewer_id: interviewerId,
          round_number: roundNumber,
          status: 'ASSIGNED',
        },
        include: interviewInclude,
      });
      await recordApplicationEvent({
        applicationId,
        actorUserId: projectManager.user_id,
        type: 'interview_assigned',
        fromStatus: application.status,
        toStatus: 'INTERVIEW_ASSIGNED',
        details: { interview_id: created.interview_id, round_number: roundNumber },
      }, tx);
      await createInterviewAssignedNotification(tx, {
        interview: created,
        application: created.application,
        vacancy: created.application?.vacancy,
      });
      return created;
    });

    const projectId = application.vacancy.project.project_id;

    await prisma.projectMemberDismissal.deleteMany({
      where: {
        project_id: projectId,
        user_id: interviewerId,
        role_in_project: MEMBER_ROLE_INTERVIEWER,
      },
    });

    await syncProjectMembers(projectId);

    logger.action('interview_assigned', {
      interview_id: interview.interview_id,
      application_id: applicationId,
      interviewer_id: interviewerId,
      round_number: roundNumber,
      assigned_by: projectManager.user_id,
    });

    await notifyInterviewAssigned({
      interviewer,
      vacancy: application.vacancy,
      project: application.vacancy.project,
    });

    return formatInterview(interview, { includeApplication: true, includeContacts: true });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('Interview round already exists for this application', 409);
    }

    throw err;
  }
}

async function getAssignedInterviews(interviewerId, query = {}) {
  const filters = parseListQuery(query, { defaultSort: 'newest' });
  const where = { interviewer_id: interviewerId };
  const [interviews, total] = await Promise.all([
    prisma.interview.findMany({
      where,
      include: interviewInclude,
      orderBy: buildPrismaOrderBy(filters.sort, {
        name: 'round_number',
        title: 'round_number',
      }, 'interview_id'),
      skip: filters.offset,
      take: filters.limit,
    }),
    prisma.interview.count({ where }),
  ]);

  return {
    items: interviews.map((interview) => formatInterview(interview, {
      includeApplication: true,
      includeContacts: true,
    })),
    pagination: buildPaginationMeta(total, filters.limit, filters.offset, interviews.length),
  };
}

async function scheduleInterview(interviewId, date, interviewer) {
  const interview = await findInterview(interviewId);

  ensureAssignedInterviewer(interview, interviewer);
  ensureInterviewCanBeChanged(interview);

  const previousStatus = interview.status;
  const previousDate = interview.date;

  const updatedInterview = await prisma.$transaction(async (tx) => {
    await tx.application.update({
      where: { application_id: interview.application_id },
      data: { status: 'INTERVIEW_SCHEDULED' },
    });

    const updated = await tx.interview.update({
      where: { interview_id: interviewId },
      data: {
        date,
        status: 'SCHEDULED',
      },
      include: interviewInclude,
    });
    await recordApplicationEvent({
      applicationId: interview.application_id,
      actorUserId: interviewer.user_id,
      type: 'interview_scheduled',
      fromStatus: interview.application.status,
      toStatus: 'INTERVIEW_SCHEDULED',
      details: { interview_id: interviewId, date: updated.date },
    }, tx);
    await createInterviewScheduledNotification(tx, {
      interview: updated,
      application: updated.application,
      vacancy: updated.application?.vacancy,
      previousStatus,
      previousDate,
    });
    return updated;
  });

  logger.action('interview_scheduled', {
    interview_id: interviewId,
    application_id: interview.application_id,
    interviewer_id: interviewer.user_id,
    date: updatedInterview.date,
    round_number: updatedInterview.round_number,
  });

  await notifyInterviewScheduled({
    interviewer: updatedInterview.interviewer,
    candidate: updatedInterview.application.user,
    vacancy: updatedInterview.application.vacancy,
    scheduledAt: updatedInterview.date,
  });

  return formatInterview(updatedInterview, { includeApplication: true, includeContacts: true });
}

async function completeInterview(interviewId, interviewer) {
  const interview = await findInterview(interviewId);

  ensureAssignedInterviewer(interview, interviewer);

  if (interview.status === 'CANCELED') {
    throw new AppError('Canceled interview cannot be completed', 400);
  }

  if (interview.status !== 'SCHEDULED' || !interview.date) {
    throw new AppError('Only a scheduled interview can be completed', 400);
  }

  const updatedInterview = await prisma.$transaction(async (tx) => {
    await tx.application.update({
      where: { application_id: interview.application_id },
      data: { status: 'INTERVIEW_COMPLETED' },
    });

    const updated = await tx.interview.update({
      where: { interview_id: interviewId },
      data: { status: 'AWAITING_EVALUATION' },
      include: interviewInclude,
    });
    await recordApplicationEvent({
      applicationId: interview.application_id,
      actorUserId: interviewer.user_id,
      type: 'interview_completed',
      fromStatus: interview.application.status,
      toStatus: 'INTERVIEW_COMPLETED',
      details: { interview_id: interviewId, round_number: interview.round_number },
    }, tx);
    await createInterviewCompletedNotification(tx, {
      interview: updated,
      application: updated.application,
      vacancy: updated.application?.vacancy,
    });
    return updated;
  });

  logger.action('interview_completed', {
    interview_id: interviewId,
    application_id: interview.application_id,
    interviewer_id: interviewer.user_id,
    round_number: updatedInterview.round_number,
  });

  return formatInterview(updatedInterview, { includeApplication: true, includeContacts: true });
}

async function cancelInterview(interviewId, user) {
  const interview = await findInterview(interviewId);

  if (isInterviewFinalized(interview.status) || isInterviewEvaluationPending(interview.status)) {
    throw new AppError('Completed interview cannot be canceled', 400);
  }

  if (interview.status === 'CANCELED') {
    throw new AppError('Interview is already canceled', 400);
  }

  if (user.role === 'INTERVIEWER') {
    ensureAssignedInterviewer(interview, user);
  } else if (user.role === 'PROJECT_MANAGER') {
    ensureProjectOwner(interview.application, user);
  } else {
    throw new AppError('Forbidden', 403);
  }

  const application = await prisma.application.findUnique({
    where: { application_id: interview.application_id },
    include: {
      interviews: {
        orderBy: { round_number: 'asc' },
      },
    },
  });

  const nextStatus = application.interviews.some(
    (item) => item.interview_id !== interview.interview_id
      && hasInterviewBeenConducted(item.status),
  )
    ? 'INTERVIEW_COMPLETED'
    : 'UNDER_REVIEW';

  const updatedInterview = await prisma.$transaction(async (tx) => {
    await tx.application.update({
      where: { application_id: interview.application_id },
      data: { status: nextStatus },
    });

    const updated = await tx.interview.update({
      where: { interview_id: interviewId },
      data: { status: 'CANCELED' },
      include: interviewInclude,
    });
    await recordApplicationEvent({
      applicationId: interview.application_id,
      actorUserId: user.user_id,
      type: 'interview_canceled',
      fromStatus: application.status,
      toStatus: nextStatus,
      details: { interview_id: interviewId, round_number: interview.round_number },
    }, tx);
    await createInterviewCanceledNotification(tx, {
      interview: updated,
      application: updated.application,
      vacancy: updated.application?.vacancy,
    });
    return updated;
  });

  logger.action('interview_canceled', {
    interview_id: interviewId,
    application_id: interview.application_id,
    canceled_by: user.user_id,
    role: user.role,
    round_number: updatedInterview.round_number,
  });

  return formatInterview(updatedInterview, { includeApplication: true, includeContacts: true });
}

module.exports = {
  assignInterviewer,
  getAssignedInterviews,
  scheduleInterview,
  completeInterview,
  cancelInterview,
};

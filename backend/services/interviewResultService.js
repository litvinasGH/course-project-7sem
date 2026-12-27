const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatInterviewResult } = require('../utils/formatters');
const { assertProjectOwner } = require('../utils/authorization');
const { isInterviewEvaluationPending, isInterviewFinalized } = require('../utils/interviewHelpers');
const logger = require('../utils/logger');
const { recordApplicationEvent } = require('./applicationHistoryService');
const { notifyInterviewResult } = require('./notificationService');

const resultInclude = {
  interview: {
    include: {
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
    },
  },
};

const interviewInclude = {
  application: {
    include: {
      vacancy: {
        include: {
          project: true,
        },
      },
      user: true,
    },
  },
  interviewer: true,
  result: true,
};

function ensureAssignedInterviewer(interview, user) {
  if (interview.interviewer_id !== user.user_id) {
    throw new AppError('Only the assigned interviewer can manage this result', 403);
  }
}

function ensureProjectOwner(application, user) {
  assertProjectOwner(application.vacancy.project, user);
}

function ensureCanViewResult(result, user) {
  const application = result.interview.application;

  if (user.role === 'INTERVIEWER') {
    ensureAssignedInterviewer(result.interview, user);
    return;
  }

  if (user.role === 'PROJECT_MANAGER') {
    ensureProjectOwner(application, user);
    return;
  }

  throw new AppError('Forbidden', 403);
}

function ensureCanViewApplicationResult(application, user) {
  if (user.role === 'CANDIDATE') {
    if (application.user_id !== user.user_id) {
      throw new AppError('Candidate can view only own application result', 403);
    }
    return;
  }

  if (user.role === 'PROJECT_MANAGER') {
    ensureProjectOwner(application, user);
    return;
  }

  throw new AppError('Forbidden', 403);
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

async function createResult(interviewId, data, interviewer) {
  const interview = await findInterview(interviewId);

  ensureAssignedInterviewer(interview, interviewer);

  if (interview.result) {
    throw new AppError('Interview already has a result', 409);
  }

  if (!isInterviewEvaluationPending(interview.status)) {
    throw new AppError('Interview must be completed before result can be created', 400);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const createdResult = await tx.interviewResult.create({
        data: {
          interview_id: interviewId,
          score: data.score,
          comment: data.comment,
          recommendation: data.recommendation,
        },
        include: resultInclude,
      });

      await tx.interview.update({
        where: { interview_id: interviewId },
        data: { status: 'COMPLETED' },
      });

      const applicationStatus = interview.application.status;
      if (data.recommendation === 'ADDITIONAL_INTERVIEW') {
        await tx.application.update({
          where: { application_id: interview.application_id },
          data: { status: 'ADDITIONAL_INTERVIEW_REQUIRED' },
        });
      }
      await recordApplicationEvent({
        applicationId: interview.application_id,
        actorUserId: interviewer.user_id,
        type: 'interview_result_created',
        fromStatus: applicationStatus,
        toStatus: data.recommendation === 'ADDITIONAL_INTERVIEW'
          ? 'ADDITIONAL_INTERVIEW_REQUIRED'
          : applicationStatus,
        details: {
          interview_id: interviewId,
          score: data.score,
          recommendation: data.recommendation,
        },
      }, tx);
      await notifyInterviewResult(tx, { result: createdResult, updated: false });

      return createdResult;
    });

    logger.action('interview_result_created', {
      result_id: result.result_id,
      interview_id: interviewId,
      interviewer_id: interviewer.user_id,
      score: result.score,
      recommendation: result.recommendation,
    });

    return formatInterviewResult(result, { includeContacts: true });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('Interview already has a result', 409);
    }

    throw err;
  }
}

async function updateResult(interviewId, data, interviewer) {
  const interview = await findInterview(interviewId);

  ensureAssignedInterviewer(interview, interviewer);

  if (!isInterviewFinalized(interview.status)) {
    throw new AppError('Only a finalized interview result can be updated', 400);
  }

  if (!interview.result) {
    throw new AppError('Interview result not found', 404);
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedResult = await tx.interviewResult.update({
      where: { interview_id: interviewId },
      data: {
        score: data.score,
        comment: data.comment,
        recommendation: data.recommendation,
      },
      include: resultInclude,
    });

    await tx.interview.update({
      where: { interview_id: interviewId },
      data: { status: 'COMPLETED' },
    });

    const applicationStatus = interview.application?.status;
    const isFinalDecision = ['ACCEPTED', 'REJECTED', 'WITHDRAWN'].includes(applicationStatus);

    if (!isFinalDecision && data.recommendation === 'ADDITIONAL_INTERVIEW') {
      await tx.application.update({
        where: { application_id: interview.application_id },
        data: { status: 'ADDITIONAL_INTERVIEW_REQUIRED' },
      });
    } else if (
      !isFinalDecision
      && interview.result.recommendation === 'ADDITIONAL_INTERVIEW'
      && applicationStatus === 'ADDITIONAL_INTERVIEW_REQUIRED'
    ) {
      await tx.application.update({
        where: { application_id: interview.application_id },
        data: { status: 'INTERVIEW_COMPLETED' },
      });
    }
    await recordApplicationEvent({
      applicationId: interview.application_id,
      actorUserId: interviewer.user_id,
      type: 'interview_result_updated',
      fromStatus: applicationStatus,
      toStatus: !isFinalDecision && data.recommendation === 'ADDITIONAL_INTERVIEW'
        ? 'ADDITIONAL_INTERVIEW_REQUIRED'
        : (!isFinalDecision
          && interview.result.recommendation === 'ADDITIONAL_INTERVIEW'
          && applicationStatus === 'ADDITIONAL_INTERVIEW_REQUIRED'
          ? 'INTERVIEW_COMPLETED'
          : applicationStatus),
      details: {
        interview_id: interviewId,
        score: data.score,
        recommendation: data.recommendation,
      },
    }, tx);
    await notifyInterviewResult(tx, { result: updatedResult, updated: true });

    return updatedResult;
  });

  logger.action('interview_result_updated', {
    result_id: result.result_id,
    interview_id: interviewId,
    interviewer_id: interviewer.user_id,
    score: result.score,
    recommendation: result.recommendation,
  });

  return formatInterviewResult(result, { includeContacts: true });
}

async function getResultByInterview(interviewId, user) {
  const result = await prisma.interviewResult.findUnique({
    where: { interview_id: interviewId },
    include: resultInclude,
  });

  if (!result) {
    throw new AppError('Interview result not found', 404);
  }

  ensureCanViewResult(result, user);

  return formatInterviewResult(result, { includeContacts: true });
}

async function getResultByApplication(applicationId, user) {
  const application = await prisma.application.findUnique({
    where: { application_id: applicationId },
    include: {
      vacancy: {
        include: {
          project: true,
        },
      },
      interviews: {
        include: {
          result: {
            include: resultInclude,
          },
        },
        orderBy: { round_number: 'desc' },
      },
    },
  });

  if (!application) {
    throw new AppError('Application not found', 404);
  }

  ensureCanViewApplicationResult(application, user);

  const interviewWithResult = application.interviews.find((item) => item.result);

  if (!interviewWithResult?.result) {
    throw new AppError('Interview result not found', 404);
  }

  return formatInterviewResult(interviewWithResult.result, {
    includeContacts: user.role !== 'CANDIDATE',
  });
}

module.exports = {
  createResult,
  updateResult,
  getResultByInterview,
  getResultByApplication,
};

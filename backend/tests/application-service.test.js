require('./helpers');
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../db');
const applicationService = require('../services/applicationService');
const { recordApplicationEvent } = require('../services/applicationHistoryService');

const original = {
  transaction: prisma.$transaction,
  findUnique: prisma.application.findUnique,
  update: prisma.application.update,
  updateMany: prisma.interview.updateMany,
  createEvent: prisma.applicationEvent.create,
};

afterEach(() => {
  prisma.$transaction = original.transaction;
  prisma.application.findUnique = original.findUnique;
  prisma.application.update = original.update;
  prisma.interview.updateMany = original.updateMany;
  prisma.applicationEvent.create = original.createEvent;
});

test('candidate withdrawal cancels active interviews and records history atomically', async () => {
  const application = {
    application_id: 81,
    user_id: 14,
    vacancy_id: 31,
    status: 'INTERVIEW_SCHEDULED',
    decision_by: null,
    decision_comment: null,
    decision_at: null,
    created_at: new Date('2026-12-25T10:00:00Z'),
    updated_at: new Date('2026-12-25T10:00:00Z'),
    interviews: [],
    events: [],
  };
  let interviewUpdate;
  let storedEvent;
  let transactionCount = 0;
  prisma.$transaction = async (callback) => {
    transactionCount += 1;
    return callback(prisma);
  };
  prisma.application.findUnique = async () => ({ ...application });
  prisma.interview.updateMany = async (query) => {
    interviewUpdate = query;
    return { count: 1 };
  };
  prisma.application.update = async ({ data }) => Object.assign(application, data);
  prisma.applicationEvent.create = async ({ data }) => {
    storedEvent = data;
    return { event_id: 901, ...data, created_at: new Date() };
  };

  const result = await applicationService.withdrawApplication(81, { user_id: 14, role: 'CANDIDATE' });

  assert.equal(transactionCount, 1);
  assert.deepEqual(interviewUpdate.where.status.in, ['ASSIGNED', 'SCHEDULED', 'AWAITING_EVALUATION']);
  assert.equal(interviewUpdate.data.status, 'CANCELED');
  assert.equal(application.status, 'WITHDRAWN');
  assert.equal(storedEvent.event_type, 'application_withdrawn');
  assert.equal(storedEvent.from_status, 'INTERVIEW_SCHEDULED');
  assert.equal(storedEvent.to_status, 'WITHDRAWN');
  assert.equal(storedEvent.actor_user_id, 14);
  assert.equal(result.status, 'withdrawn');
});

test('candidate cannot withdraw another candidate application or a final application', async () => {
  prisma.application.findUnique = async () => ({
    application_id: 82,
    user_id: 15,
    status: 'SUBMITTED',
    interviews: [],
  });
  await assert.rejects(
    () => applicationService.withdrawApplication(82, { user_id: 14, role: 'CANDIDATE' }),
    (error) => error.statusCode === 403,
  );

  prisma.application.findUnique = async () => ({
    application_id: 82,
    user_id: 14,
    status: 'ACCEPTED',
    interviews: [],
  });
  await assert.rejects(
    () => applicationService.withdrawApplication(82, { user_id: 14, role: 'CANDIDATE' }),
    (error) => error.statusCode === 400,
  );
});

test('application history writes a minimal, structured event through the supplied transaction client', async () => {
  let query;
  const client = {
    applicationEvent: {
      create: async (value) => {
        query = value;
        return value;
      },
    },
  };
  await recordApplicationEvent({
    applicationId: 7,
    actorUserId: 3,
    type: 'interview_result_created',
    fromStatus: 'INTERVIEW_COMPLETED',
    toStatus: 'INTERVIEW_COMPLETED',
    details: { score: 9 },
  }, client);

  assert.deepEqual(query.data, {
    application_id: 7,
    actor_user_id: 3,
    event_type: 'interview_result_created',
    from_status: 'INTERVIEW_COMPLETED',
    to_status: 'INTERVIEW_COMPLETED',
    details: { score: 9 },
  });
});

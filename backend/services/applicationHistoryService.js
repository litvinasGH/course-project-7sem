const prisma = require('../db');

async function recordApplicationEvent(data, client = prisma) {
  return client.applicationEvent.create({
    data: {
      application_id: data.applicationId,
      actor_user_id: data.actorUserId ?? null,
      event_type: data.type,
      from_status: data.fromStatus ?? null,
      to_status: data.toStatus ?? null,
      details: data.details ?? undefined,
    },
  });
}

module.exports = {
  recordApplicationEvent,
};

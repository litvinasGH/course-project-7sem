const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatNotification } = require('../utils/formatters');
const { parsePagination, buildPaginationMeta } = require('../utils/listQuery');

function getNotificationDelegate(client) {
  const delegate = (client || prisma).notification;
  return delegate || null;
}

async function createNotification(client, payload) {
  const delegate = getNotificationDelegate(client);

  if (!delegate || typeof delegate.create !== 'function') {
    return null;
  }

  const {
    userId,
    type,
    title,
    message,
    link = null,
    data,
    dedupeKey,
  } = payload || {};

  if (!userId || !type || !message || !dedupeKey) {
    return null;
  }

  const where = {
    user_id_dedupe_key: {
      user_id: Number(userId),
      dedupe_key: dedupeKey,
    },
  };

  if (typeof delegate.findUnique === 'function') {
    const existing = await delegate.findUnique({ where });

    if (existing) {
      return existing;
    }
  }

  const record = {
    user_id: Number(userId),
    type,
    title: title || type,
    message,
    link,
    dedupe_key: dedupeKey,
    ...(data !== undefined ? { data } : {}),
  };

  try {
    return await delegate.create({ data: record });
  } catch (err) {
    if (err?.code === 'P2002') {
      if (typeof delegate.findUnique === 'function') {
        return delegate.findUnique({ where });
      }

      return null;
    }

    throw err;
  }
}

function uniqueRecipients(recipients) {
  const seen = new Set();

  return (recipients || []).filter((recipient) => {
    if (!recipient?.user_id || seen.has(recipient.user_id)) {
      return false;
    }

    seen.add(recipient.user_id);
    return true;
  });
}

async function notifyApplicationSubmitted(client, { application, vacancy, candidate }) {
  const owner = vacancy?.project?.owner;
  if (!owner?.user_id || !vacancy) {
    return null;
  }

  const candidateName = candidate?.name || 'A candidate';
  const vacancyTitle = vacancy.title || `#${vacancy.vacancy_id}`;
  const projectName = vacancy.project?.name || '';
  const link = `/vacancies/${vacancy.vacancy_id}`;

  return createNotification(client, {
    userId: owner.user_id,
    type: 'application_submitted',
    title: 'New application',
    message: `${candidateName} applied to "${vacancyTitle}"`,
    link,
    data: {
      application_id: application?.application_id,
      vacancy_id: vacancy.vacancy_id,
      vacancy_title: vacancyTitle,
      project_id: vacancy.project?.project_id,
      project_name: projectName,
      candidate_name: candidateName,
    },
    dedupeKey: `application:${application?.application_id}:submitted`,
  });
}

async function notifyApplicationDecision(client, {
  application,
  vacancy,
  candidate,
  status,
  comment,
}) {
  if (!candidate?.user_id || !vacancy) {
    return null;
  }

  const vacancyTitle = vacancy.title || `#${vacancy.vacancy_id}`;
  const projectName = vacancy.project?.name || '';
  const data = {
    application_id: application?.application_id,
    vacancy_id: vacancy.vacancy_id,
    vacancy_title: vacancyTitle,
    project_id: vacancy.project?.project_id,
    project_name: projectName,
    status: String(status || '').toLowerCase(),
    comment: comment || null,
  };
  const interviewCount = Array.isArray(application?.interviews) ? application.interviews.length : 0;
  const dedupeKey = `application:${application?.application_id}:decision:${status}:${interviewCount}`;

  if (status === 'ACCEPTED') {
    return createNotification(client, {
      userId: candidate.user_id,
      type: 'application_accepted',
      title: 'Application accepted',
      message: `Your application for "${vacancyTitle}" was accepted`,
      link: '/applications',
      data,
      dedupeKey,
    });
  }

  if (status === 'REJECTED') {
    return createNotification(client, {
      userId: candidate.user_id,
      type: 'application_rejected',
      title: 'Application rejected',
      message: `Your application for "${vacancyTitle}" was rejected`,
      link: '/applications',
      data,
      dedupeKey,
    });
  }

  return createNotification(client, {
    userId: candidate.user_id,
    type: 'additional_interview_requested',
    title: 'Additional interview requested',
    message: `An additional interview was requested for "${vacancyTitle}"`,
    link: '/applications',
    data,
    dedupeKey,
  });
}

async function notifyApplicationWithdrawn(client, { application, vacancy, candidate }) {
  const owner = vacancy?.project?.owner;
  if (!owner?.user_id || !vacancy) {
    return null;
  }

  const candidateName = candidate?.name || 'A candidate';
  const vacancyTitle = vacancy.title || `#${vacancy.vacancy_id}`;

  return createNotification(client, {
    userId: owner.user_id,
    type: 'application_withdrawn',
    title: 'Application withdrawn',
    message: `${candidateName} withdrew the application for "${vacancyTitle}"`,
    link: `/vacancies/${vacancy.vacancy_id}`,
    data: {
      application_id: application?.application_id,
      vacancy_id: vacancy.vacancy_id,
      vacancy_title: vacancyTitle,
      project_id: vacancy.project?.project_id,
      project_name: vacancy.project?.name || '',
      candidate_name: candidateName,
    },
    dedupeKey: `application:${application?.application_id}:withdrawn`,
  });
}

async function notifyInterviewAssigned(client, { interview, application, vacancy }) {
  const candidate = application?.user || interview?.application?.user;
  const resolvedVacancy = vacancy || application?.vacancy || interview?.application?.vacancy;

  if (!candidate?.user_id || !interview || !resolvedVacancy) {
    return null;
  }

  const vacancyTitle = resolvedVacancy.title || `#${resolvedVacancy.vacancy_id}`;

  return createNotification(client, {
    userId: candidate.user_id,
    type: 'interview_assigned',
    title: 'Interview assigned',
    message: `An interview was assigned for "${vacancyTitle}"`,
    link: '/applications',
    data: {
      interview_id: interview.interview_id,
      application_id: interview.application_id,
      vacancy_id: resolvedVacancy.vacancy_id,
      vacancy_title: vacancyTitle,
      project_id: resolvedVacancy.project?.project_id,
      project_name: resolvedVacancy.project?.name || '',
      round_number: interview.round_number,
    },
    dedupeKey: `interview:${interview.interview_id}:assigned`,
  });
}

async function notifyInterviewScheduled(client, {
  interview,
  application,
  vacancy,
  previousStatus,
  previousDate,
}) {
  const resolvedApplication = application || interview?.application;
  const resolvedVacancy = vacancy || resolvedApplication?.vacancy;
  const candidate = resolvedApplication?.user;
  const interviewer = interview?.interviewer;
  const participants = uniqueRecipients([candidate, interviewer]);

  if (!interview || !resolvedVacancy || !participants.length) {
    return null;
  }

  const dateValue = interview.date ? new Date(interview.date) : null;
  const dateIso = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toISOString() : '';
  const previousIso = previousDate ? new Date(previousDate).toISOString() : '';
  const rescheduled = previousStatus === 'SCHEDULED' && Boolean(dateIso) && dateIso !== previousIso;
  const type = rescheduled ? 'interview_rescheduled' : 'interview_scheduled';
  const vacancyTitle = resolvedVacancy.title || `#${resolvedVacancy.vacancy_id}`;
  const dateText = dateIso || 'the scheduled time';
  const data = {
    interview_id: interview.interview_id,
    application_id: interview.application_id,
    vacancy_id: resolvedVacancy.vacancy_id,
    vacancy_title: vacancyTitle,
    project_id: resolvedVacancy.project?.project_id,
    project_name: resolvedVacancy.project?.name || '',
    round_number: interview.round_number,
    date: dateIso,
  };

  return Promise.all(participants.map((recipient) => createNotification(client, {
    userId: recipient.user_id,
    type,
    title: rescheduled ? 'Interview rescheduled' : 'Interview scheduled',
    message: rescheduled
      ? `Interview for "${vacancyTitle}" was rescheduled to ${dateText}`
      : `Interview for "${vacancyTitle}" is scheduled for ${dateText}`,
    link: recipient.user_id === candidate?.user_id ? '/applications' : '/interviews',
    data,
    dedupeKey: `interview:${interview.interview_id}:${type}:${dateIso}`,
  })));
}

async function notifyInterviewCanceled(client, { interview, application, vacancy }) {
  const resolvedApplication = application || interview?.application;
  const resolvedVacancy = vacancy || resolvedApplication?.vacancy;
  const candidate = resolvedApplication?.user;
  const interviewer = interview?.interviewer;
  const participants = uniqueRecipients([candidate, interviewer]);

  if (!interview || !resolvedVacancy || !participants.length) {
    return null;
  }

  const vacancyTitle = resolvedVacancy.title || `#${resolvedVacancy.vacancy_id}`;
  const data = {
    interview_id: interview.interview_id,
    application_id: interview.application_id,
    vacancy_id: resolvedVacancy.vacancy_id,
    vacancy_title: vacancyTitle,
    project_id: resolvedVacancy.project?.project_id,
    project_name: resolvedVacancy.project?.name || '',
    round_number: interview.round_number,
  };

  return Promise.all(participants.map((recipient) => createNotification(client, {
    userId: recipient.user_id,
    type: 'interview_canceled',
    title: 'Interview canceled',
    message: `Interview for "${vacancyTitle}" was canceled`,
    link: recipient.user_id === candidate?.user_id ? '/applications' : '/interviews',
    data,
    dedupeKey: `interview:${interview.interview_id}:canceled`,
  })));
}

async function notifyInterviewCompleted(client, { interview, application, vacancy }) {
  const resolvedApplication = application || interview?.application;
  const resolvedVacancy = vacancy || resolvedApplication?.vacancy;
  const candidate = resolvedApplication?.user;

  if (!candidate?.user_id || !interview || !resolvedVacancy) {
    return null;
  }

  const vacancyTitle = resolvedVacancy.title || `#${resolvedVacancy.vacancy_id}`;

  return createNotification(client, {
    userId: candidate.user_id,
    type: 'interview_completed',
    title: 'Interview completed',
    message: `The interview for "${vacancyTitle}" has been completed`,
    link: '/applications',
    data: {
      interview_id: interview.interview_id,
      application_id: interview.application_id,
      vacancy_id: resolvedVacancy.vacancy_id,
      vacancy_title: vacancyTitle,
      project_id: resolvedVacancy.project?.project_id,
      project_name: resolvedVacancy.project?.name || '',
      round_number: interview.round_number,
    },
    dedupeKey: `interview:${interview.interview_id}:completed`,
  });
}

async function notifyInterviewResult(client, { result, updated = false }) {
  const interview = result?.interview;
  const application = interview?.application;
  const candidate = application?.user;
  const vacancy = application?.vacancy;

  if (!candidate?.user_id || !result || !interview || !vacancy) {
    return null;
  }

  const vacancyTitle = vacancy.title || `#${vacancy.vacancy_id}`;
  const dedupeKey = updated
    ? `interview:${interview.interview_id}:result:${result.result_id}:updated:${result.score}:${result.recommendation}`
    : `interview:${interview.interview_id}:result:${result.result_id}`;

  return createNotification(client, {
    userId: candidate.user_id,
    type: updated ? 'interview_result_updated' : 'interview_result_published',
    title: updated ? 'Interview result updated' : 'Interview result published',
    message: updated
      ? `An interview result for "${vacancyTitle}" was updated`
      : `An interview result for "${vacancyTitle}" is available`,
    link: '/applications',
    data: {
      interview_id: interview.interview_id,
      application_id: interview.application_id,
      vacancy_id: vacancy.vacancy_id,
      vacancy_title: vacancyTitle,
      project_id: vacancy.project?.project_id,
      project_name: vacancy.project?.name || '',
      result_id: result.result_id,
      score: result.score,
      recommendation: String(result.recommendation || '').toLowerCase(),
    },
    dedupeKey,
  });
}

async function notifyProjectMemberAdded(client, { memberId, memberUserId, project, roleInProject }) {
  if (!memberUserId || !project) {
    return null;
  }

  const membershipPart = memberId ?? 'current';

  return createNotification(client, {
    userId: memberUserId,
    type: 'project_member_added',
    title: 'Added to project team',
    message: `You were added to "${project.name}" as ${roleInProject}`,
    link: `/projects/${project.project_id}`,
    data: {
      project_id: project.project_id,
      project_name: project.name,
      role_in_project: roleInProject,
    },
    dedupeKey: `project:${project.project_id}:member:${memberUserId}:${roleInProject}:${membershipPart}:added`,
  });
}

async function notifyProjectMemberRemoved(client, { memberId, memberUserId, project, roleInProject }) {
  if (!memberUserId || !project) {
    return null;
  }

  const membershipPart = memberId ?? 'current';

  return createNotification(client, {
    userId: memberUserId,
    type: 'project_member_removed',
    title: 'Removed from project team',
    message: `You were removed from "${project.name}" (${roleInProject})`,
    link: '/projects',
    data: {
      project_id: project.project_id,
      project_name: project.name,
      role_in_project: roleInProject,
    },
    dedupeKey: `project:${project.project_id}:member:${memberUserId}:${roleInProject}:${membershipPart}:removed`,
  });
}

async function listNotifications(userId, query = {}) {
  const pagination = parsePagination(query);
  const status = ['read', 'unread'].includes(query.status) ? query.status : 'all';
  const where = { user_id: userId };

  if (status === 'read') {
    where.read_at = { not: null };
  } else if (status === 'unread') {
    where.read_at = null;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { notification_id: 'desc' }],
      skip: pagination.offset,
      take: pagination.limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: { user_id: userId, read_at: null },
    }),
  ]);

  return {
    items: notifications.map(formatNotification),
    pagination: buildPaginationMeta(
      total,
      pagination.limit,
      pagination.offset,
      notifications.length,
    ),
    unreadCount,
  };
}

async function getUnreadCount(userId) {
  const unreadCount = await prisma.notification.count({
    where: { user_id: userId, read_at: null },
  });

  return { unreadCount };
}

async function markNotificationRead(notificationId, userId) {
  const notification = await prisma.notification.findFirst({
    where: {
      notification_id: Number(notificationId),
      user_id: Number(userId),
    },
  });

  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  if (notification.read_at) {
    return formatNotification(notification);
  }

  const updated = await prisma.notification.update({
    where: { notification_id: notification.notification_id },
    data: { read_at: new Date() },
  });

  return formatNotification(updated);
}

async function markAllNotificationsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { user_id: Number(userId), read_at: null },
    data: { read_at: new Date() },
  });

  return {
    updated: result?.count || 0,
    unreadCount: 0,
  };
}

async function deleteNotification(notificationId, userId) {
  const result = await prisma.notification.deleteMany({
    where: {
      notification_id: Number(notificationId),
      user_id: Number(userId),
    },
  });

  if (!result?.count) {
    throw new AppError('Notification not found', 404);
  }

  return { deleted: true };
}

module.exports = {
  createNotification,
  notifyApplicationSubmitted,
  notifyApplicationDecision,
  notifyApplicationWithdrawn,
  notifyInterviewAssigned,
  notifyInterviewScheduled,
  notifyInterviewCanceled,
  notifyInterviewCompleted,
  notifyInterviewResult,
  notifyProjectMemberAdded,
  notifyProjectMemberRemoved,
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
};

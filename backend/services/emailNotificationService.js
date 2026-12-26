const config = require('../utils/config');
const { sendEmail } = require('./emailService');
const templates = require('./emailTemplates');
const logger = require('../utils/logger');

function appUrl(path) {
  return `${config.frontendUrl.replace(/\/$/, '')}${path}`;
}

async function safeSend(recipient, templateBuilder) {
  if (!recipient?.email) {
    return;
  }

  try {
    const { subject, text, html } = templateBuilder();
    await sendEmail({
      to: recipient.email,
      subject,
      text,
      html,
    });
  } catch (err) {
    logger.error('notification_email_failed', {
      message: err.message,
    });
  }
}

async function sendVerificationEmail(user, rawToken) {
  const verifyUrl = appUrl(`/verify-email?token=${encodeURIComponent(rawToken)}`);
  await safeSend(user, () => templates.verificationEmail({
    name: user.name,
    verifyUrl,
  }));
}

async function sendPasswordResetEmail(user, rawToken) {
  const resetUrl = appUrl(`/reset-password?token=${encodeURIComponent(rawToken)}`);
  await safeSend(user, () => templates.passwordResetEmail({
    name: user.name,
    resetUrl,
  }));
}

async function sendEmailChangeEmail(user, newEmail, rawToken) {
  const verifyUrl = appUrl(`/verify-email?token=${encodeURIComponent(rawToken)}`);
  const recipient = { ...user, email: newEmail };

  await safeSend(recipient, () => templates.emailChangeEmail({
    name: user.name,
    newEmail,
    verifyUrl,
  }));
}

async function notifyInterviewAssigned({ interviewer, vacancy, project }) {
  await safeSend(interviewer, () => templates.interviewAssignedEmail({
    recipientName: interviewer.name,
    vacancyTitle: vacancy.title,
    projectName: project.name,
    interviewsUrl: appUrl('/interviews'),
  }));
}

async function notifyInterviewScheduled({ interviewer, candidate, vacancy, scheduledAt }) {
  const formatted = scheduledAt instanceof Date
    ? scheduledAt.toISOString()
    : String(scheduledAt);

  await Promise.all([
    safeSend(interviewer, () => templates.interviewScheduledEmail({
      recipientName: interviewer.name,
      vacancyTitle: vacancy.title,
      scheduledAt: formatted,
      interviewsUrl: appUrl('/interviews'),
    })),
    safeSend(candidate, () => templates.interviewScheduledEmail({
      recipientName: candidate.name,
      vacancyTitle: vacancy.title,
      scheduledAt: formatted,
      interviewsUrl: appUrl('/applications'),
    })),
  ]);
}

async function notifyNewApplication({ projectOwner, candidate, vacancy }) {
  await safeSend(projectOwner, () => templates.applicationReceivedEmail({
    recipientName: projectOwner.name,
    candidateName: candidate.name,
    vacancyTitle: vacancy.title,
    vacancyUrl: appUrl(`/vacancies/${vacancy.vacancy_id}`),
  }));
}

async function notifyApplicationDecision({ candidate, vacancy, status, comment }) {
  const decision = status === 'ACCEPTED' ? 'accepted' : status === 'REJECTED' ? 'rejected' : 'updated';

  if (status === 'ADDITIONAL_INTERVIEW_REQUIRED') {
    await safeSend(candidate, () => templates.additionalInterviewEmail({
      recipientName: candidate.name,
      vacancyTitle: vacancy.title,
    }));
    return;
  }

  await safeSend(candidate, () => templates.applicationDecisionEmail({
    recipientName: candidate.name,
    vacancyTitle: vacancy.title,
    decision,
    comment,
  }));
}

async function notifyProjectMemberAdded({ memberUser, project, roleInProject }) {
  await safeSend(memberUser, () => templates.projectMemberAddedEmail({
    recipientName: memberUser.name,
    projectName: project.name,
    role: roleInProject,
    projectUrl: appUrl(`/projects/${project.project_id}`),
  }));
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendEmailChangeEmail,
  notifyInterviewAssigned,
  notifyInterviewScheduled,
  notifyNewApplication,
  notifyApplicationDecision,
  notifyProjectMemberAdded,
};

function layout(title, body) {
  return {
    subject: title,
    text: `${title}\n\n${body}\n`,
    html: `<h2>${title}</h2><p>${body.replace(/\n/g, '<br>')}</p>`,
  };
}

function verificationEmail({ name, verifyUrl }) {
  const body = `Hello ${name},\n\nPlease verify your email address by opening this link:\n${verifyUrl}\n\nIf you did not create an account, you can ignore this message.`;
  return layout('Verify your email address', body);
}

function passwordResetEmail({ name, resetUrl }) {
  const body = `Hello ${name},\n\nReset your password using this link:\n${resetUrl}\n\nThis link expires soon. If you did not request a reset, ignore this message.`;
  return layout('Reset your password', body);
}

function emailChangeEmail({ name, newEmail, verifyUrl }) {
  const body = `Hello ${name},\n\nPlease confirm your new email address (${newEmail}) by opening this link:\n${verifyUrl}\n\nYour current email stays active until this change is confirmed. This link expires soon. If you did not request this change, ignore this message.`;
  return layout('Confirm your new email address', body);
}

function interviewAssignedEmail({ recipientName, vacancyTitle, projectName, interviewsUrl }) {
  const body = `Hello ${recipientName},\n\nYou were assigned to interview for "${vacancyTitle}" (${projectName}).\n\nOpen your interviews: ${interviewsUrl}`;
  return layout('Interview assigned', body);
}

function interviewScheduledEmail({ recipientName, vacancyTitle, scheduledAt, interviewsUrl }) {
  const body = `Hello ${recipientName},\n\nYour interview for "${vacancyTitle}" is scheduled for ${scheduledAt}.\n\nDetails: ${interviewsUrl}`;
  return layout('Interview scheduled', body);
}

function applicationReceivedEmail({ recipientName, candidateName, vacancyTitle, vacancyUrl }) {
  const body = `Hello ${recipientName},\n\n${candidateName} applied to "${vacancyTitle}".\n\nReview applications: ${vacancyUrl}`;
  return layout('New application received', body);
}

function applicationDecisionEmail({ recipientName, vacancyTitle, decision, comment }) {
  const commentLine = comment ? `\nComment: ${comment}` : '';
  const body = `Hello ${recipientName},\n\nYour application for "${vacancyTitle}" was ${decision}.${commentLine}`;
  return layout(`Application ${decision}`, body);
}

function additionalInterviewEmail({ recipientName, vacancyTitle }) {
  const body = `Hello ${recipientName},\n\nAn additional interview round was requested for "${vacancyTitle}".`;
  return layout('Additional interview requested', body);
}

function projectMemberAddedEmail({ recipientName, projectName, role, projectUrl }) {
  const body = `Hello ${recipientName},\n\nYou were added to project "${projectName}" as ${role}.\n\nView project: ${projectUrl}`;
  return layout('Added to project team', body);
}

module.exports = {
  verificationEmail,
  passwordResetEmail,
  emailChangeEmail,
  interviewAssignedEmail,
  interviewScheduledEmail,
  applicationReceivedEmail,
  applicationDecisionEmail,
  additionalInterviewEmail,
  projectMemberAddedEmail,
};

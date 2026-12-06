const nodemailer = require('nodemailer');
const config = require('../utils/config');
const { isSmtpConfigured } = require('../utils/config');
const logger = require('../utils/logger');

let transporter;

function getTransporter() {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth: config.smtpUser
        ? {
          user: config.smtpUser,
          pass: config.smtpPassword,
        }
        : undefined,
    });
  }

  return transporter;
}

async function sendEmail({ to, subject, text, html }) {
  if (!isSmtpConfigured()) {
    logger.warn('email_skipped_smtp_not_configured', { to, subject });
    return { skipped: true };
  }

  const transport = getTransporter();
  const info = await transport.sendMail({
    from: config.smtpFrom,
    to,
    subject,
    text,
    html: html || text.replace(/\n/g, '<br>'),
  });

  logger.action('email_sent', { to, subject, messageId: info.messageId });
  return info;
}

module.exports = {
  sendEmail,
};

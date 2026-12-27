const notificationService = require('../services/notificationService');

async function listNotifications(req, res) {
  const result = await notificationService.listNotifications(req.user.user_id, req.query);
  res.json({
    notifications: result.items,
    pagination: result.pagination,
    unread_count: result.unreadCount,
  });
}

async function getUnreadCount(req, res) {
  const result = await notificationService.getUnreadCount(req.user.user_id);
  res.json({ unread_count: result.unreadCount });
}

async function markNotificationRead(req, res) {
  const notification = await notificationService.markNotificationRead(
    req.params.notificationId,
    req.user.user_id,
  );
  res.json({ notification });
}

async function markAllRead(req, res) {
  const result = await notificationService.markAllNotificationsRead(req.user.user_id);
  res.json({
    updated: result.updated,
    unread_count: result.unreadCount,
  });
}

async function deleteNotification(req, res) {
  await notificationService.deleteNotification(
    req.params.notificationId,
    req.user.user_id,
  );
  res.status(204).send();
}

module.exports = {
  listNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllRead,
  deleteNotification,
};

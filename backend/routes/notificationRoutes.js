const express = require('express');
const notificationController = require('../controllers/notificationController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const {
  validateParams,
  validateQuery,
} = require('../middleware/validationMiddleware');
const {
  validateNotificationListQuery,
  validateNotificationParams,
} = require('../utils/validators');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  validateQuery(validateNotificationListQuery),
  asyncHandler(notificationController.listNotifications),
);

router.get('/unread-count', asyncHandler(notificationController.getUnreadCount));
router.get('/unread_count', asyncHandler(notificationController.getUnreadCount));

router.post('/read-all', asyncHandler(notificationController.markAllRead));
router.patch('/read-all', asyncHandler(notificationController.markAllRead));
router.post('/mark-all-read', asyncHandler(notificationController.markAllRead));

router.patch(
  '/:notificationId/read',
  validateParams(validateNotificationParams),
  asyncHandler(notificationController.markNotificationRead),
);
router.post(
  '/:notificationId/read',
  validateParams(validateNotificationParams),
  asyncHandler(notificationController.markNotificationRead),
);

router.delete(
  '/:notificationId',
  validateParams(validateNotificationParams),
  asyncHandler(notificationController.deleteNotification),
);

module.exports = router;

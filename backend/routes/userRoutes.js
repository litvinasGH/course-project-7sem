const express = require('express');
const userController = require('../controllers/userController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { validateQuery } = require('../middleware/validationMiddleware');
const { validateParams } = require('../middleware/validationMiddleware');
const { validateUserSearchQuery, validateUserIdParams } = require('../utils/validators');

const router = express.Router();

router.get(
  '/search',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateQuery(validateUserSearchQuery),
  asyncHandler(userController.searchUsers),
);

router.get(
  '/:userId/public',
  authenticate,
  validateParams(validateUserIdParams),
  asyncHandler(userController.getPublicProfile),
);

module.exports = router;

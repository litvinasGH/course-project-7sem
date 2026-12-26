const express = require('express');
const applicationController = require('../controllers/applicationController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const {
  validateBody,
  validateParams,
  validateQuery,
} = require('../middleware/validationMiddleware');
const {
  validateApplicationDecisionBody,
  validateApplicationParams,
  validateListSearchQuery,
} = require('../utils/validators');

const router = express.Router();

router.get(
  '/my',
  authenticate,
  authorizeRoles('CANDIDATE'),
  validateQuery(validateListSearchQuery),
  asyncHandler(applicationController.getMyApplications),
);

router.put(
  '/:applicationId/decision',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateApplicationParams),
  validateBody(validateApplicationDecisionBody),
  asyncHandler(applicationController.makeDecision),
);

router.post(
  '/:applicationId/withdraw',
  authenticate,
  authorizeRoles('CANDIDATE'),
  validateParams(validateApplicationParams),
  asyncHandler(applicationController.withdrawApplication),
);

module.exports = router;

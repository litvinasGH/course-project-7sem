const express = require('express');
const applicationController = require('../controllers/applicationController');
const vacancyController = require('../controllers/vacancyController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { validateParams } = require('../middleware/validationMiddleware');
const { validateBody } = require('../middleware/validationMiddleware');
const {
  validateVacancyParams,
  validateApplyBody,
  validateVacancyUpdateBody,
} = require('../utils/validators');

const { validateQuery } = require('../middleware/validationMiddleware');
const { validateVacancySearchQuery, validateListSearchQuery } = require('../utils/validators');

const router = express.Router();

router.get(
  '/',
  authenticate,
  validateQuery(validateVacancySearchQuery),
  asyncHandler(vacancyController.searchVacancies),
);

router.get(
  '/:vacancyId',
  authenticate,
  validateParams(validateVacancyParams),
  asyncHandler(vacancyController.getVacancy),
);

router.patch(
  '/:vacancyId',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateVacancyParams),
  validateBody(validateVacancyUpdateBody),
  asyncHandler(vacancyController.updateVacancy),
);

router.delete(
  '/:vacancyId',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateVacancyParams),
  asyncHandler(vacancyController.deleteVacancy),
);

router.get(
  '/:vacancyId/applications',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateVacancyParams),
  validateQuery(validateListSearchQuery),
  asyncHandler(applicationController.getVacancyApplications),
);

router.post(
  '/:vacancyId/applications',
  authenticate,
  authorizeRoles('CANDIDATE'),
  validateParams(validateVacancyParams),
  validateBody(validateApplyBody),
  asyncHandler(applicationController.applyToVacancy),
);

module.exports = router;

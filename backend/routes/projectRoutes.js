const express = require('express');
const projectController = require('../controllers/projectController');
const imageController = require('../controllers/imageController');
const { uploadCover } = require('../middleware/uploadMiddleware');
const projectMemberController = require('../controllers/projectMemberController');
const vacancyController = require('../controllers/vacancyController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { validateBody, validateParams, validateQuery } = require('../middleware/validationMiddleware');
const {
  validateProjectBody,
  validateProjectUpdateBody,
  validateVacancyBody,
  validateProjectParams,
  validateProjectMemberBody,
  validateProjectMemberParams,
  validateListSearchQuery,
  validateVacancySearchQuery,
} = require('../utils/validators');

const router = express.Router();

router.get(
  '/',
  authenticate,
  validateQuery(validateListSearchQuery),
  asyncHandler(projectController.getProjects),
);

router.get(
  '/:projectId',
  authenticate,
  validateParams(validateProjectParams),
  asyncHandler(projectController.getProject),
);

router.patch(
  '/:projectId',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectParams),
  validateBody(validateProjectUpdateBody),
  asyncHandler(projectController.updateProject),
);

router.post(
  '/',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateBody(validateProjectBody),
  asyncHandler(projectController.createProject),
);

router.delete(
  '/:projectId',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectParams),
  asyncHandler(projectController.deleteProject),
);

router.post(
  '/:projectId/cover',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectParams),
  uploadCover,
  asyncHandler(imageController.uploadProjectCover),
);

router.get(
  '/:projectId/members',
  authenticate,
  validateParams(validateProjectParams),
  validateQuery(validateListSearchQuery),
  asyncHandler(projectMemberController.getProjectMembers),
);

router.post(
  '/:projectId/members',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectParams),
  validateBody(validateProjectMemberBody),
  asyncHandler(projectMemberController.addProjectMember),
);

router.delete(
  '/:projectId/members/:memberId',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectMemberParams),
  asyncHandler(projectMemberController.removeProjectMember),
);

router.get(
  '/:projectId/vacancies',
  authenticate,
  validateParams(validateProjectParams),
  validateQuery(validateVacancySearchQuery),
  asyncHandler(vacancyController.getProjectVacancies),
);

router.post(
  '/:projectId/vacancies',
  authenticate,
  authorizeRoles('PROJECT_MANAGER'),
  validateParams(validateProjectParams),
  validateBody(validateVacancyBody),
  asyncHandler(vacancyController.createVacancy),
);

module.exports = router;

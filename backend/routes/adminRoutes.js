const express = require('express');
const adminController = require('../controllers/adminController');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const {
  validateBody,
  validateParams,
  validateQuery,
} = require('../middleware/validationMiddleware');
const {
  validateAdminUserIdParams,
  validateProjectParams,
  validateVacancyParams,
  validateTagIdParams,
  validateAdminUserListQuery,
  validateAdminProjectListQuery,
  validateAdminVacancyListQuery,
  validateAdminTagListQuery,
  validateAdminBlockBody,
  validateAdminUserStatusBody,
  validateAdminRoleUpdateBody,
  validateAdminModerationBody,
  validateAdminTagCreateBody,
  validateAdminTagUpdateBody,
  validateAdminTagAvailabilityBody,
} = require('../utils/validators');

const router = express.Router();

router.use(authenticate, authorizeRoles('ADMIN'));

router.get('/overview', asyncHandler(adminController.getOverview));

router.get(
  '/users',
  validateQuery(validateAdminUserListQuery),
  asyncHandler(adminController.listUsers),
);

router.get(
  '/users/:userId',
  validateParams(validateAdminUserIdParams),
  asyncHandler(adminController.getUser),
);

router.get(
  '/users/:userId/activity',
  validateParams(validateAdminUserIdParams),
  asyncHandler(adminController.getUserActivity),
);

router.patch(
  '/users/:userId/status',
  validateParams(validateAdminUserIdParams),
  validateBody(validateAdminUserStatusBody),
  asyncHandler(adminController.updateUserStatus),
);

router.post(
  '/users/:userId/block',
  validateParams(validateAdminUserIdParams),
  validateBody(validateAdminBlockBody),
  asyncHandler(adminController.blockUser),
);

router.post(
  '/users/:userId/unblock',
  validateParams(validateAdminUserIdParams),
  asyncHandler(adminController.unblockUser),
);

router.post(
  '/users/:userId/role',
  validateParams(validateAdminUserIdParams),
  validateBody(validateAdminRoleUpdateBody),
  asyncHandler(adminController.updateUserRole),
);

router.patch(
  '/users/:userId/role',
  validateParams(validateAdminUserIdParams),
  validateBody(validateAdminRoleUpdateBody),
  asyncHandler(adminController.updateUserRole),
);

router.get(
  '/projects',
  validateQuery(validateAdminProjectListQuery),
  asyncHandler(adminController.listProjects),
);

router.get(
  '/projects/:projectId',
  validateParams(validateProjectParams),
  asyncHandler(adminController.getProject),
);

router.patch(
  '/projects/:projectId/moderation',
  validateParams(validateProjectParams),
  validateBody(validateAdminModerationBody),
  asyncHandler(adminController.moderateProject),
);

router.post(
  '/projects/:projectId/moderation',
  validateParams(validateProjectParams),
  validateBody(validateAdminModerationBody),
  asyncHandler(adminController.moderateProject),
);

router.get(
  '/vacancies',
  validateQuery(validateAdminVacancyListQuery),
  asyncHandler(adminController.listVacancies),
);

router.get(
  '/vacancies/:vacancyId',
  validateParams(validateVacancyParams),
  asyncHandler(adminController.getVacancy),
);

router.patch(
  '/vacancies/:vacancyId/moderation',
  validateParams(validateVacancyParams),
  validateBody(validateAdminModerationBody),
  asyncHandler(adminController.moderateVacancy),
);

router.post(
  '/vacancies/:vacancyId/moderation',
  validateParams(validateVacancyParams),
  validateBody(validateAdminModerationBody),
  asyncHandler(adminController.moderateVacancy),
);

router.get(
  '/tags',
  validateQuery(validateAdminTagListQuery),
  asyncHandler(adminController.listTags),
);

router.post(
  '/tags',
  validateBody(validateAdminTagCreateBody),
  asyncHandler(adminController.createTag),
);

router.get(
  '/tags/:tagId',
  validateParams(validateTagIdParams),
  asyncHandler(adminController.getTag),
);

router.patch(
  '/tags/:tagId',
  validateParams(validateTagIdParams),
  validateBody(validateAdminTagUpdateBody),
  asyncHandler(adminController.updateTag),
);

router.patch(
  '/tags/:tagId/availability',
  validateParams(validateTagIdParams),
  validateBody(validateAdminTagAvailabilityBody),
  asyncHandler(adminController.setTagAvailability),
);

module.exports = router;

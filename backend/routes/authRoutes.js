const express = require('express');
const authController = require('../controllers/authController');
const oauthController = require('../controllers/oauthController');
const imageController = require('../controllers/imageController');
const { uploadAvatar } = require('../middleware/uploadMiddleware');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validationMiddleware');
const {
  validateRegisterBody,
  validateLoginBody,
  validateProfileBody,
  validateProfileSetupBody,
  validateResendVerificationBody,
  validateForgotPasswordBody,
  validateResetPasswordBody,
  validateVerifyEmailQuery,
} = require('../utils/validators');
const { validateQuery } = require('../middleware/validationMiddleware');

const router = express.Router();

router.post(
  '/register',
  validateBody(validateRegisterBody),
  asyncHandler(authController.register),
);

router.post(
  '/login',
  validateBody(validateLoginBody),
  asyncHandler(authController.login),
);

router.get(
  '/verify-email',
  validateQuery(validateVerifyEmailQuery),
  asyncHandler(authController.verifyEmail),
);

router.post(
  '/resend-verification',
  validateBody(validateResendVerificationBody),
  asyncHandler(authController.resendVerification),
);

router.post(
  '/forgot-password',
  validateBody(validateForgotPasswordBody),
  asyncHandler(authController.forgotPassword),
);

router.post(
  '/reset-password',
  validateBody(validateResetPasswordBody),
  asyncHandler(authController.resetPassword),
);

router.get('/oauth/github', asyncHandler(oauthController.githubStart));
router.get('/oauth/github/callback', asyncHandler(oauthController.githubCallback));
router.get('/oauth/google', asyncHandler(oauthController.googleStart));
router.get('/oauth/google/callback', asyncHandler(oauthController.googleCallback));

router.get('/me', authenticate, asyncHandler(authController.me));

router.patch(
  '/profile',
  authenticate,
  validateBody(validateProfileBody),
  asyncHandler(authController.updateProfile),
);

router.patch(
  '/profile/setup',
  authenticate,
  validateBody(validateProfileSetupBody),
  asyncHandler(authController.completeOnboarding),
);

router.post(
  '/profile/avatar',
  authenticate,
  uploadAvatar,
  asyncHandler(imageController.uploadAvatar),
);

module.exports = router;

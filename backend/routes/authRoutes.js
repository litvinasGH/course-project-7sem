const express = require('express');
const authController = require('../controllers/authController');
const oauthController = require('../controllers/oauthController');
const imageController = require('../controllers/imageController');
const { uploadAvatar } = require('../middleware/uploadMiddleware');
const asyncHandler = require('../utils/asyncHandler');
const {
  authenticate,
  requireRecentAuthMiddleware,
} = require('../middleware/authMiddleware');
const { validateBody, validateQuery } = require('../middleware/validationMiddleware');
const {
  loginIpLimiter,
  loginEmailLimiter,
  registerLimiter,
  resendVerificationLimiter,
  resendVerificationEmailLimiter,
  forgotPasswordLimiter,
  forgotPasswordEmailLimiter,
  resetPasswordLimiter,
  verifyEmailLimiter,
  oauthStartLimiter,
  oauthCallbackLimiter,
  reauthLimiter,
} = require('../middleware/rateLimitMiddleware');
const {
  validateRegisterBody,
  validateLoginBody,
  validateProfileBody,
  validateProfileSetupBody,
  validateResendVerificationBody,
  validateForgotPasswordBody,
  validateResetPasswordBody,
  validateVerifyEmailQuery,
  validatePasswordSetBody,
  validatePasswordChangeBody,
  validateReauthBody,
} = require('../utils/validators');

const router = express.Router();

router.get('/csrf', asyncHandler(authController.csrf));

router.post(
  '/register',
  registerLimiter,
  validateBody(validateRegisterBody),
  asyncHandler(authController.register),
);

router.post(
  '/login',
  loginIpLimiter,
  loginEmailLimiter,
  validateBody(validateLoginBody),
  asyncHandler(authController.login),
);

router.post('/logout', asyncHandler(authController.logout));

router.get(
  '/verify-email',
  verifyEmailLimiter,
  validateQuery(validateVerifyEmailQuery),
  asyncHandler(authController.verifyEmail),
);

router.post(
  '/verify-email',
  verifyEmailLimiter,
  validateBody(validateVerifyEmailQuery),
  asyncHandler(authController.verifyEmail),
);

router.post(
  '/resend-verification',
  resendVerificationLimiter,
  resendVerificationEmailLimiter,
  validateBody(validateResendVerificationBody),
  asyncHandler(authController.resendVerification),
);

router.post(
  '/email-change/resend',
  resendVerificationLimiter,
  resendVerificationEmailLimiter,
  validateBody(validateResendVerificationBody),
  asyncHandler(authController.resendVerification),
);

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  forgotPasswordEmailLimiter,
  validateBody(validateForgotPasswordBody),
  asyncHandler(authController.forgotPassword),
);

router.post(
  '/reset-password',
  resetPasswordLimiter,
  validateBody(validateResetPasswordBody),
  asyncHandler(authController.resetPassword),
);

router.get(
  '/oauth/github',
  oauthStartLimiter,
  asyncHandler(oauthController.githubStart),
);
router.get(
  '/oauth/github/link',
  authenticate,
  oauthStartLimiter,
  asyncHandler(oauthController.githubLinkStart),
);
router.get(
  '/oauth/github/reauth',
  authenticate,
  oauthStartLimiter,
  asyncHandler(oauthController.githubReauthStart),
);
router.get(
  '/oauth/github/callback',
  oauthCallbackLimiter,
  asyncHandler(oauthController.githubCallback),
);

router.get(
  '/oauth/google',
  oauthStartLimiter,
  asyncHandler(oauthController.googleStart),
);
router.get(
  '/oauth/google/link',
  authenticate,
  oauthStartLimiter,
  asyncHandler(oauthController.googleLinkStart),
);
router.get(
  '/oauth/google/reauth',
  authenticate,
  oauthStartLimiter,
  asyncHandler(oauthController.googleReauthStart),
);
router.get(
  '/oauth/google/callback',
  oauthCallbackLimiter,
  asyncHandler(oauthController.googleCallback),
);

router.get('/me', authenticate, asyncHandler(authController.me));

router.get('/security', authenticate, asyncHandler(authController.getSecurity));

router.post(
  '/security/password',
  authenticate,
  requireRecentAuthMiddleware,
  validateBody(validatePasswordSetBody),
  asyncHandler(authController.setPassword),
);

router.put(
  '/security/password',
  authenticate,
  validateBody(validatePasswordChangeBody),
  asyncHandler(authController.changePassword),
);

router.delete(
  '/security/password',
  authenticate,
  requireRecentAuthMiddleware,
  asyncHandler(authController.removePassword),
);

router.post(
  '/security/reauth',
  authenticate,
  reauthLimiter,
  validateBody(validateReauthBody),
  asyncHandler(authController.reauthPassword),
);

router.delete(
  '/security/oauth/:provider',
  authenticate,
  requireRecentAuthMiddleware,
  asyncHandler(authController.unlinkOAuthProvider),
);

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

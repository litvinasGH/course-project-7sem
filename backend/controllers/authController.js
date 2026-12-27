const authService = require('../services/authService');
const AppError = require('../utils/appError');
const { clearAuthCookie, setAuthCookie } = require('../utils/cookies');
const { issueCsrfCookie } = require('../middleware/csrfMiddleware');
const { isRecentSession, requireRecentAuth } = require('../middleware/authMiddleware');

function establishSession(res, user) {
  const token = authService.issueSessionToken(user);
  setAuthCookie(res, token);
  issueCsrfCookie(res);
  return token;
}

async function register(req, res) {
  const result = await authService.registerUser(req.body);
  res.status(201).json(result);
}

async function login(req, res) {
  const result = await authService.loginUser(req.body);
  establishSession(res, result.user);
  res.json(result);
}

async function logout(req, res) {
  clearAuthCookie(res);
  issueCsrfCookie(res);
  res.json({ message: 'Logged out.' });
}

async function csrf(req, res) {
  if (!req.csrfToken) {
    throw new AppError('Unable to initialize CSRF protection', 500);
  }

  res.json({ csrfToken: req.csrfToken });
}

async function me(req, res) {
  res.json({ user: authService.getCurrentUser(req.user) });
}

async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user, req.body);

  if (req.body.newPassword) {
    establishSession(res, user);
  }

  res.json({ user });
}

async function completeOnboarding(req, res) {
  const result = await authService.completeOnboarding(req.user, req.body);
  establishSession(res, result.user);
  res.json(result);
}

async function verifyEmail(req, res) {
  const token = req.body?.token || req.query?.token;

  if (!token) {
    throw new AppError('Verification token is required', 400);
  }

  const result = await authService.verifyEmail(token);
  establishSession(res, result.user);
  res.json(result);
}
async function resendVerification(req, res) {
  const result = await authService.resendVerificationEmail(req.body.email);
  res.json(result);
}

async function forgotPassword(req, res) {
  const result = await authService.requestPasswordReset(req.body.email);
  res.json(result);
}

async function resetPassword(req, res) {
  const result = await authService.resetPassword(req.body.token, req.body.password);
  res.json(result);
}

async function getSecurity(req, res) {
  const security = await authService.getSecurityState(req.user, isRecentSession(req));
  res.json({ security });
}

async function setPassword(req, res) {
  requireRecentAuth(req);
  const user = await authService.setPassword(req.user, req.body.password);
  const security = await authService.getSecurityStateByUserId(req.user.user_id, isRecentSession(req));
  res.json({ user, security });
}

async function changePassword(req, res) {
  const user = await authService.changePassword(
    req.user,
    req.body.currentPassword,
    req.body.newPassword,
  );
  establishSession(res, user);
  const security = await authService.getSecurityStateByUserId(user.user_id, true);
  res.json({ user, security });
}

async function removePassword(req, res) {
  requireRecentAuth(req);
  const user = await authService.removePassword(req.user);
  const security = await authService.getSecurityStateByUserId(user.user_id, isRecentSession(req));
  res.json({ user, security });
}

async function unlinkOAuthProvider(req, res) {
  requireRecentAuth(req);
  await authService.unlinkOAuthProvider(req.user, req.params.provider);
  const security = await authService.getSecurityStateByUserId(
    req.user.user_id,
    isRecentSession(req),
  );
  res.json({ security });
}

async function reauthPassword(req, res) {
  const user = await authService.reauthenticateWithPassword(req.user, req.body.password);
  establishSession(res, user);
  const security = await authService.getSecurityStateByUserId(user.user_id, true);
  res.json({ user, security });
}

module.exports = {
  register,
  login,
  logout,
  csrf,
  me,
  updateProfile,
  completeOnboarding,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getSecurity,
  setPassword,
  changePassword,
  removePassword,
  unlinkOAuthProvider,
  reauthPassword,
};

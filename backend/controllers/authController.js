const authService = require('../services/authService');

async function register(req, res) {
  const result = await authService.registerUser(req.body);
  res.status(201).json(result);
}

async function login(req, res) {
  const result = await authService.loginUser(req.body);
  res.json(result);
}

async function me(req, res) {
  res.json({ user: authService.getCurrentUser(req.user) });
}

async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user, req.body);
  res.json({ user });
}

async function completeOnboarding(req, res) {
  const result = await authService.completeOnboarding(req.user, req.body);
  res.json(result);
}

async function verifyEmail(req, res) {
  const result = await authService.verifyEmail(req.query.token);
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

module.exports = {
  register,
  login,
  me,
  updateProfile,
  completeOnboarding,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
};

const config = require('../utils/config');
const oauthService = require('../services/oauthService');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');

function redirectToFrontend(res, provider, params) {
  const search = new URLSearchParams({ provider, ...params });
  res.redirect(`${config.frontendUrl}/oauth/callback?${search.toString()}`);
}

function oauthStart(getAuthorizeUrl, provider) {
  return (req, res, next) => {
    try {
      const url = getAuthorizeUrl();
      res.redirect(url);
    } catch (err) {
      if (err instanceof AppError) {
        redirectToFrontend(res, provider, { error: err.message });
        return;
      }

      next(err);
    }
  };
}

function oauthCallback(handleCallback, provider, fallbackErrorMessage) {
  return async (req, res) => {
    const { code, state, error, error_description: errorDescription } = req.query;

    if (error) {
      logger.warn(`${provider}_oauth_denied`, { error, errorDescription });
      redirectToFrontend(res, provider, {
        error: errorDescription || error || `${provider} authorization was denied`,
      });
      return;
    }

    try {
      const result = await handleCallback(code, state);

      redirectToFrontend(res, provider, {
        token: result.token,
        setup: result.needsProfileSetup ? '1' : '0',
      });
    } catch (err) {
      const message = err instanceof AppError
        ? err.message
        : fallbackErrorMessage;

      logger.warn(`${provider}_oauth_callback_failed`, { message });

      redirectToFrontend(res, provider, {
        error: message,
      });
    }
  };
}

module.exports = {
  githubStart: oauthStart(oauthService.getGitHubAuthorizeUrl, 'github'),
  githubCallback: oauthCallback(
    oauthService.handleGitHubCallback,
    'github',
    'GitHub sign-in failed',
  ),
  googleStart: oauthStart(oauthService.getGoogleAuthorizeUrl, 'google'),
  googleCallback: oauthCallback(
    oauthService.handleGoogleCallback,
    'google',
    'Google sign-in failed',
  ),
};

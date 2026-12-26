const config = require('../utils/config');
const oauthService = require('../services/oauthService');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');
const {
  getAuthToken,
  setAuthCookie,
  getCookie,
  setCookie,
  clearCookie,
} = require('../utils/cookies');
const { issueCsrfCookie, tokensMatch } = require('../middleware/csrfMiddleware');
const { isRecentSession } = require('../middleware/authMiddleware');
const { createSessionToken } = require('../utils/session');

function redirectToFrontend(res, pathname, params = null) {
  const query = params ? `?${new URLSearchParams(params).toString()}` : '';
  res.redirect(`${config.frontendUrl}${pathname}${query}`);
}

function oauthStateCookieName(provider) {
  return `oauth_state_${provider}`;
}

function readStateBinding(req, provider) {
  const value = getCookie(req, oauthStateCookieName(provider)) || '';
  const separator = value.indexOf(':');

  if (separator === -1) {
    return { mode: '', state: '' };
  }

  return {
    mode: value.slice(0, separator),
    state: value.slice(separator + 1),
  };
}

function clearStateBinding(res, provider) {
  clearCookie(res, oauthStateCookieName(provider), {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'Lax',
  });
}

function redirectOAuthError(res, mode, provider, message, params = {}) {
  if (mode === 'link' || mode === 'reauth') {
    redirectToFrontend(res, '/profile', {
      tab: 'security',
      oauth_error: message,
      provider,
      ...params,
    });
    return;
  }

  redirectToFrontend(res, '/oauth/callback', {
    provider,
    error: message,
    ...params,
  });
}

function oauthStart(getAuthorizeUrl, provider, mode = 'login') {
  return async (req, res, next) => {
    try {
      if (mode === 'link' && !isRecentSession(req)) {
        throw new AppError('Recent re-authentication is required', 403);
      }

      const sessionToken = req.auth?.token || getAuthToken(req);
      const url = await getAuthorizeUrl({
        mode,
        user: mode === 'login' ? undefined : req.user,
        sessionToken: mode === 'login' ? undefined : sessionToken,
      });
      const rawState = new URL(url).searchParams.get('state');

      if (!rawState) {
        throw new AppError('Unable to initialize OAuth flow', 500);
      }

      setCookie(res, oauthStateCookieName(provider), `${mode}:${rawState}`, {
        httpOnly: true,
        secure: config.cookieSecure,
        sameSite: 'Lax',
        maxAge: Math.max(60, config.oauthStateTtlSeconds),
      });

      res.redirect(url);
    } catch (err) {
      if (err instanceof AppError) {
        redirectOAuthError(res, mode, provider, err.message);
        return;
      }

      next(err);
    }
  };
}

function oauthCallback(handleCallback, provider, fallbackErrorMessage) {
  return async (req, res) => {
    const { code, state, error } = req.query;
    const binding = readStateBinding(req, provider);

    clearStateBinding(res, provider);

    if (error) {
      logger.warn(`${provider}_oauth_denied`, { provider });
      redirectOAuthError(res, binding.mode, provider, 'Authorization was denied');
      return;
    }

    if (
      typeof state !== 'string'
      || !binding.state
      || !tokensMatch(state, binding.state)
    ) {
      logger.warn(`${provider}_oauth_state_rejected`, { provider });
      redirectOAuthError(
        res,
        binding.mode,
        provider,
        'Invalid or expired OAuth state',
        { oauth: 'error' },
      );
      return;
    }

    try {
      const sessionToken = getAuthToken(req);
      const result = await handleCallback(code, state, { sessionToken });
      const token = createSessionToken(result.user);
      setAuthCookie(res, token);
      issueCsrfCookie(res);

      if (result.mode === 'link') {
        redirectToFrontend(res, '/profile', {
          tab: 'security',
          oauth: result.alreadyLinked ? 'already_linked' : 'linked',
          provider,
        });
        return;
      }

      if (result.mode === 'reauth') {
        redirectToFrontend(res, '/profile', {
          tab: 'security',
          reauth: 'oauth',
          provider,
        });
        return;
      }

      redirectToFrontend(res, '/oauth/callback', {
        provider,
        setup: result.needsProfileSetup ? '1' : '0',
      });
    } catch (err) {
      const message = err instanceof AppError
        ? err.message
        : fallbackErrorMessage;
      const mode = err?.oauthMode || binding.mode;

      logger.warn(`${provider}_oauth_callback_failed`, {
        reason: err instanceof AppError ? err.message : 'unexpected_error',
        mode: mode || 'login',
      });

      redirectOAuthError(res, mode, provider, message, { oauth: 'error' });
    }
  };
}

module.exports = {
  githubStart: oauthStart(oauthService.getGitHubAuthorizeUrl, 'github', 'login'),
  githubLinkStart: oauthStart(oauthService.getGitHubAuthorizeUrl, 'github', 'link'),
  githubReauthStart: oauthStart(oauthService.getGitHubAuthorizeUrl, 'github', 'reauth'),
  githubCallback: oauthCallback(
    oauthService.handleGitHubCallback,
    'github',
    'GitHub sign-in failed',
  ),
  googleStart: oauthStart(oauthService.getGoogleAuthorizeUrl, 'google', 'login'),
  googleLinkStart: oauthStart(oauthService.getGoogleAuthorizeUrl, 'google', 'link'),
  googleReauthStart: oauthStart(oauthService.getGoogleAuthorizeUrl, 'google', 'reauth'),
  googleCallback: oauthCallback(
    oauthService.handleGoogleCallback,
    'google',
    'Google sign-in failed',
  ),
};

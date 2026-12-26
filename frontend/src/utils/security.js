export const SIGN_IN_PROVIDERS = ['google', 'github'];

function findProvider(security, provider) {
  return security?.providers?.find((entry) => entry.provider === provider) || null;
}

export function getSignInMethodStatuses(security) {
  const providers = {};

  for (const provider of SIGN_IN_PROVIDERS) {
    const entry = findProvider(security, provider);
    providers[provider] = {
      connected: Boolean(entry?.connected),
      username: entry?.username || null,
      avatarUrl: entry?.avatar_url || null,
      canUnlink: Boolean(entry?.connected && entry?.can_unlink),
    };
  }

  return {
    providers,
    passwordSet: Boolean(security?.password_set),
    passwordUsable: Boolean(security?.password_usable),
    canRemovePassword: Boolean(security?.can_remove_password),
    reauthFresh: Boolean(security?.reauth_fresh),
    pendingEmail: security?.pending_email || null,
  };
}

export function canChangeSignInMethods(security) {
  return Boolean(security?.reauth_fresh);
}

export function resolveReauthOptions(statuses) {
  const options = [];

  for (const provider of SIGN_IN_PROVIDERS) {
    if (statuses.providers[provider]?.connected) {
      options.push(provider);
    }
  }

  if (statuses.passwordSet) {
    options.push('password');
  }

  return options;
}

export function oauthLinkPath(provider) {
  return `/api/auth/oauth/${provider}/link`;
}

export function oauthReauthPath(provider) {
  return `/api/auth/oauth/${provider}/reauth`;
}

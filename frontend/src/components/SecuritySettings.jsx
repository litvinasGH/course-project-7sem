import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Alert from './Alert.jsx';
import Avatar from './Avatar.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Field from './Field.jsx';
import { LoadingState } from './StateBlock.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { translateApiMessage } from '../i18n/apiErrors';
import { logger } from '../utils/logger';
import {
  PASSWORD_MIN_LENGTH,
  collectErrors,
  createValidators,
  hasErrors,
} from '../utils/validation';
import {
  SIGN_IN_PROVIDERS,
  getSignInMethodStatuses,
  oauthLinkPath,
  oauthReauthPath,
  resolveReauthOptions,
} from '../utils/security';

const EMPTY_PASSWORD_FORM = {
  current_password: '',
  new_password: '',
  confirm_password: '',
};

export default function SecuritySettings() {
  const { applyUser } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const validators = useMemo(() => createValidators(t), [t]);
  const [security, setSecurity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [passwordMode, setPasswordMode] = useState('');
  const [passwordForm, setPasswordForm] = useState(EMPTY_PASSWORD_FORM);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [removePasswordDialog, setRemovePasswordDialog] = useState(false);

  const loadSecurity = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }

    try {
      const { data } = await authApi.security();
      setSecurity(data.security);
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('security_load_failed', { message: text });
      setError(text);
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [t]);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);

      try {
        const { data } = await authApi.security();

        if (active) {
          setSecurity(data.security);
        }
      } catch (err) {
        const text = getApiError(err, t);
        logger.error('security_load_failed', { message: text });

        if (active) {
          setError(text);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    run();

    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const provider = params.get('provider') || '';
    const providerName = SIGN_IN_PROVIDERS.includes(provider)
      ? t(`profile.security.providers.${provider}`)
      : provider;
    const oauthError = params.get('oauth_error');
    const oauthStatus = params.get('oauth');
    const reauthStatus = params.get('reauth');

    if (oauthError) {
      setError(translateApiMessage(oauthError, t));
      return;
    }

    if (oauthStatus === 'linked') {
      setMessage(t('profile.security.providerLinked', { provider: providerName }));
    } else if (oauthStatus === 'already_linked') {
      setMessage(t('profile.security.providerAlreadyLinked', { provider: providerName }));
    } else if (reauthStatus === 'oauth') {
      setMessage(t('profile.security.reauthSuccess'));
    }
  }, [location.search, t]);

  const statuses = useMemo(() => getSignInMethodStatuses(security), [security]);
  const reauthFresh = Boolean(security?.reauth_fresh);
  const reauthOptions = useMemo(() => resolveReauthOptions(statuses), [statuses]);
  const canReauthWithPassword = reauthOptions.includes('password');
  const oauthReauthProviders = SIGN_IN_PROVIDERS.filter(
    (provider) => reauthOptions.includes(provider),
  );

  function updatePasswordField(event) {
    const { name, value } = event.target;
    setPasswordForm((current) => ({ ...current, [name]: value }));
    setPasswordErrors((current) => ({ ...current, [name]: '' }));
  }

  function openPasswordForm(mode) {
    setPasswordMode(mode);
    setPasswordForm(EMPTY_PASSWORD_FORM);
    setPasswordErrors({});
    setError('');
    setMessage('');
  }

  function closePasswordForm() {
    setPasswordMode('');
    setPasswordForm(EMPTY_PASSWORD_FORM);
    setPasswordErrors({});
  }

  async function submitPasswordForm(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const isSetMode = passwordMode === 'set';
    const nextErrors = collectErrors({
      current_password: isSetMode ? '' : validators.validatePasswordRequired(passwordForm.current_password),
      new_password: validators.validatePassword(passwordForm.new_password),
      confirm_password: validators.validatePasswordMatch(
        passwordForm.new_password,
        passwordForm.confirm_password,
      ),
    });

    setPasswordErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    setBusy(isSetMode ? 'set-password' : 'change-password');

    try {
      const payload = isSetMode
        ? {
            password: passwordForm.new_password,
            confirm_password: passwordForm.confirm_password,
          }
        : {
            current_password: passwordForm.current_password,
            new_password: passwordForm.new_password,
            confirm_password: passwordForm.confirm_password,
          };
      const { data } = isSetMode
        ? await authApi.setPassword(payload)
        : await authApi.changePassword(payload);

      if (data.user) {
        applyUser(data.user);
      }

      setSecurity(data.security);
      closePasswordForm();
      setMessage(
        isSetMode
          ? t('profile.security.passwordSetSuccess')
          : t('profile.security.passwordChangedSuccess'),
      );
      logger.action(isSetMode ? 'security_password_set' : 'security_password_changed');
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('security_password_update_failed', { message: text });
      setError(text);
    } finally {
      setBusy('');
    }
  }

  async function submitReauthPassword(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setReauthError('');

    if (!reauthPassword) {
      setReauthError(t('validation.passwordRequired'));
      return;
    }

    setBusy('reauth');

    try {
      const { data } = await authApi.reauthPassword(reauthPassword);

      if (data.user) {
        applyUser(data.user);
      }

      setSecurity(data.security);
      setReauthPassword('');
      setMessage(t('profile.security.reauthSuccess'));
      logger.action('security_reauth_password');
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('security_reauth_failed', { message: text });
      setReauthError(text);
    } finally {
      setBusy('');
    }
  }

  async function confirmUnlink() {
    if (!unlinkTarget) {
      return;
    }

    const provider = unlinkTarget;
    setError('');
    setMessage('');
    setBusy('unlink');

    try {
      const { data } = await authApi.unlinkOAuth(provider);
      setSecurity(data.security);
      setUnlinkTarget(null);
      setMessage(t('profile.security.providerUnlinked', {
        provider: t(`profile.security.providers.${provider}`),
      }));
      logger.action('security_oauth_unlinked', { provider });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('security_oauth_unlink_failed', { provider, message: text });
      setError(text);
      setUnlinkTarget(null);
    } finally {
      setBusy('');
    }
  }

  async function confirmRemovePassword() {
    setError('');
    setMessage('');
    setBusy('remove-password');

    try {
      const { data } = await authApi.removePassword();

      if (data.user) {
        applyUser(data.user);
      }

      setSecurity(data.security);
      setRemovePasswordDialog(false);
      setPasswordMode('');
      setMessage(t('profile.security.passwordRemovedSuccess'));
      logger.action('security_password_removed');
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('security_password_remove_failed', { message: text });
      setError(text);
      setRemovePasswordDialog(false);
    } finally {
      setBusy('');
    }
  }

  const providerLabels = {
    google: t('profile.security.providers.google'),
    github: t('profile.security.providers.github'),
  };

  return (
    <section className="panel dashboard-card form-grid" id="security">
      <div>
        <h2>{t('profile.security.title')}</h2>
        <p className="muted">{t('profile.security.description')}</p>
      </div>

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      {loading && !security ? (
        <LoadingState>{t('profile.security.loading')}</LoadingState>
      ) : null}

      {!loading && !security ? (
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            setError('');
            loadSecurity();
          }}
        >
          {t('health.retry')}
        </button>
      ) : null}

      {security ? (
        <>
          {!reauthFresh ? (
            <div className="subpanel security-reauth">
              <h3>{t('profile.security.reauthTitle')}</h3>
              <p className="muted">{t('profile.security.reauthDescription')}</p>
              {canReauthWithPassword ? (
                <form className="form-grid" onSubmit={submitReauthPassword}>
                  <Field
                    label={t('profile.security.reauthPasswordLabel')}
                    error={reauthError}
                  >
                    <input
                      type="password"
                      value={reauthPassword}
                      onChange={(event) => {
                        setReauthPassword(event.target.value);
                        setReauthError('');
                      }}
                      autoComplete="current-password"
                    />
                  </Field>
                  <div>
                    <button
                      className="button primary"
                      type="submit"
                      disabled={Boolean(busy)}
                    >
                      {busy === 'reauth'
                        ? t('profile.security.reauthPasswordSubmitting')
                        : t('profile.security.reauthPasswordSubmit')}
                    </button>
                  </div>
                </form>
              ) : null}
              {oauthReauthProviders.length ? (
                <div className="button-row security-reauth-oauth">
                  {oauthReauthProviders.map((provider) => (
                    <button
                      key={provider}
                      className="button secondary"
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => window.location.assign(oauthReauthPath(provider))}
                    >
                      {t('profile.security.reauthOAuth', {
                        provider: providerLabels[provider],
                      })}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="security-methods">
            {SIGN_IN_PROVIDERS.map((provider) => {
              const providerStatus = statuses.providers[provider];
              const label = providerLabels[provider];

              return (
                <article className="subpanel security-method" key={provider}>
                  <div className="security-method-header">
                    <div className="person-row">
                      {providerStatus.connected && providerStatus.username ? (
                        <Avatar
                          user={{
                            name: providerStatus.username,
                            avatar_url: providerStatus.avatarUrl,
                          }}
                          name={providerStatus.username}
                          size="md"
                        />
                      ) : null}
                      <div>
                        <h3>{label}</h3>
                        <p className="muted">
                          {providerStatus.connected
                            ? t('profile.security.connected')
                            : t('profile.security.notConnected')}
                        </p>
                      </div>
                    </div>
                  </div>

                  {providerStatus.connected ? (
                    <div className="stack compact-stack">
                      {providerStatus.username ? (
                        <p className="meta">
                          {t('profile.security.providerAccount', {
                            username: providerStatus.username,
                          })}
                        </p>
                      ) : null}
                      {!providerStatus.canUnlink ? (
                        <p className="muted">{t('profile.security.lastMethodHint')}</p>
                      ) : null}
                      <div>
                        <button
                          className="button danger"
                          type="button"
                          disabled={!reauthFresh || Boolean(busy) || !providerStatus.canUnlink}
                          onClick={() => setUnlinkTarget(provider)}
                          title={!reauthFresh ? t('profile.security.reauthRequiredHint') : undefined}
                        >
                          {t('profile.security.unlink', { provider: label })}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <button
                        className="button secondary"
                        type="button"
                        disabled={!reauthFresh || Boolean(busy)}
                        onClick={() => window.location.assign(oauthLinkPath(provider))}
                        title={!reauthFresh ? t('profile.security.reauthRequiredHint') : undefined}
                      >
                        {t('profile.security.connect', { provider: label })}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}

            <article className="subpanel security-method security-method--password">
              <div className="security-method-header">
                <div>
                  <h3>{t('profile.security.passwordTitle')}</h3>
                  <p className="muted">
                    {statuses.passwordSet
                      ? t('profile.security.passwordSet')
                      : t('profile.security.passwordNotSet')}
                  </p>
                </div>
              </div>

              {statuses.passwordSet && !statuses.passwordUsable ? (
                <p className="muted">{t('profile.security.passwordUnverified')}</p>
              ) : null}

              {passwordMode ? (
                <form className="form-grid" onSubmit={submitPasswordForm}>
                  {passwordMode === 'change' ? (
                    <Field
                      label={t('profile.security.currentPassword')}
                      error={passwordErrors.current_password}
                    >
                      <input
                        name="current_password"
                        type="password"
                        value={passwordForm.current_password}
                        onChange={updatePasswordField}
                        autoComplete="current-password"
                        required
                      />
                    </Field>
                  ) : null}
                  <Field
                    label={t('profile.security.newPassword')}
                    error={passwordErrors.new_password}
                    hint={t('profile.security.passwordSetHint', { min: PASSWORD_MIN_LENGTH })}
                  >
                    <input
                      name="new_password"
                      type="password"
                      value={passwordForm.new_password}
                      onChange={updatePasswordField}
                      autoComplete="new-password"
                      minLength={PASSWORD_MIN_LENGTH}
                      required
                    />
                  </Field>
                  <Field
                    label={t('profile.security.confirmPassword')}
                    error={passwordErrors.confirm_password}
                  >
                    <input
                      name="confirm_password"
                      type="password"
                      value={passwordForm.confirm_password}
                      onChange={updatePasswordField}
                      autoComplete="new-password"
                      required
                    />
                  </Field>
                  <div className="button-row">
                    <button
                      className="button primary"
                      type="submit"
                      disabled={Boolean(busy)}
                    >
                      {busy === 'set-password' || busy === 'change-password'
                        ? t('common.saving')
                        : passwordMode === 'set'
                          ? t('profile.security.passwordSetSubmit')
                          : t('profile.security.passwordChangeSubmit')}
                    </button>
                    <button
                      className="button secondary"
                      type="button"
                      onClick={closePasswordForm}
                      disabled={Boolean(busy)}
                    >
                      {t('profile.security.cancelAction')}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="button-row">
                  {statuses.passwordSet ? (
                    <button
                      className="button secondary"
                      type="button"
                      onClick={() => openPasswordForm('change')}
                      disabled={Boolean(busy)}
                    >
                      {t('profile.security.passwordChangeAction')}
                    </button>
                  ) : (
                    <button
                      className="button primary"
                      type="button"
                      onClick={() => openPasswordForm('set')}
                      disabled={!reauthFresh || Boolean(busy)}
                      title={!reauthFresh ? t('profile.security.reauthRequiredHint') : undefined}
                    >
                      {t('profile.security.passwordSetAction')}
                    </button>
                  )}
                  {statuses.passwordSet ? (
                    <button
                      className="button danger"
                      type="button"
                      onClick={() => setRemovePasswordDialog(true)}
                      disabled={
                        !reauthFresh
                        || Boolean(busy)
                        || !statuses.canRemovePassword
                      }
                      title={
                        !statuses.canRemovePassword
                          ? t('profile.security.passwordRemoveUnavailable')
                          : !reauthFresh
                            ? t('profile.security.reauthRequiredHint')
                            : undefined
                      }
                    >
                      {t('profile.security.passwordRemoveAction')}
                    </button>
                  ) : null}
                </div>
              )}

              {statuses.passwordSet && !statuses.canRemovePassword ? (
                <p className="muted">{t('profile.security.passwordRemoveUnavailable')}</p>
              ) : null}
            </article>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        title={unlinkTarget ? t('profile.security.unlinkTitle', {
          provider: providerLabels[unlinkTarget],
        }) : ''}
        description={unlinkTarget ? t('profile.security.unlinkDescription', {
          provider: providerLabels[unlinkTarget],
        }) : ''}
        confirmLabel={unlinkTarget ? t('profile.security.unlink', {
          provider: providerLabels[unlinkTarget],
        }) : ''}
        busy={busy === 'unlink'}
        onConfirm={confirmUnlink}
        onCancel={() => {
          if (busy !== 'unlink') {
            setUnlinkTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={removePasswordDialog}
        title={t('profile.security.passwordRemoveTitle')}
        description={t('profile.security.passwordRemoveDescription')}
        confirmLabel={t('profile.security.passwordRemoveAction')}
        busy={busy === 'remove-password'}
        onConfirm={confirmRemovePassword}
        onCancel={() => {
          if (busy !== 'remove-password') {
            setRemovePasswordDialog(false);
          }
        }}
      />
    </section>
  );
}

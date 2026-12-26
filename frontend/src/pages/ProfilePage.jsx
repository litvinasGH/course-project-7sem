import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Avatar from '../components/Avatar.jsx';
import AvatarUpload from '../components/AvatarUpload.jsx';
import Field from '../components/Field.jsx';
import GitHubLink from '../components/GitHubLink.jsx';
import LanguageSwitcher from '../components/LanguageSwitcher.jsx';
import SecuritySettings from '../components/SecuritySettings.jsx';
import ThemeSwitcher from '../components/ThemeSwitcher.jsx';
import { PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import ContactFields, { contactValuesFromUser, hasContactMethod } from '../components/ContactFields.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { normalizeGithubInput } from '../utils/github';
import { roleLabel } from '../utils/labels';
import { logger } from '../utils/logger';
import { createValidators, collectErrors, hasErrors } from '../utils/validation';

const GITHUB_USERNAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

export default function ProfilePage() {
  const { user, updateProfile, applyUser, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    bio: '',
    github_username: '',
    contact_phone: '',
    contact_telegram: '',
    contact_other: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingBusy, setPendingBusy] = useState('');

  useEffect(() => {
    if (!user) {
      return;
    }

    setForm({
      name: user.name || '',
      email: user.email || '',
      bio: user.bio || '',
      github_username: user.github_username || '',
      ...contactValuesFromUser(user),
    });
  }, [user]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  function updateContactField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  function validateBio(value) {
    if (value.length > 500) {
      return t('profile.setup.bioTooLong');
    }

    return '';
  }

  function validateGithubUsername(value) {
    const normalized = normalizeGithubInput(value);

    if (!normalized) {
      return '';
    }

    if (!GITHUB_USERNAME_PATTERN.test(normalized)) {
      return t('profile.setup.githubInvalid');
    }

    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const githubUsername = normalizeGithubInput(form.github_username);

    const nextErrors = collectErrors({
      name: validators.validateName(form.name),
      email: validators.validateEmail(form.email),
      bio: validateBio(form.bio),
      github_username: validateGithubUsername(form.github_username),
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim(),
        bio: form.bio.trim() || null,
        github_username: githubUsername || null,
        contact_phone: form.contact_phone.trim() || null,
        contact_telegram: form.contact_telegram.trim() || null,
        contact_other: form.contact_other.trim() || null,
      };
      const enteredEmail = form.email.trim();
      const emailChanged = enteredEmail.toLowerCase() !== String(user.email || '').toLowerCase();

      // Omit unchanged email so a profile edit does not cancel a pending email change.
      if (emailChanged) {
        payload.email = enteredEmail;
      }

      if (!hasContactMethod({ ...payload, email: user.email })) {
        setError(t('vacancy.contactRequired'));
        setSubmitting(false);
        return;
      }

      const updatedUser = await updateProfile(payload);
      const createdPendingEmail = Boolean(updatedUser?.pending_email)
        && updatedUser.pending_email !== (user.pending_email || null);

      setMessage(createdPendingEmail
        ? t('profile.emailChange.pendingSent', { email: updatedUser.pending_email })
        : t('profile.updated'));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('profile_update_failed', { message: text });
      setError(text);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendPendingEmail() {
    if (!user?.pending_email) {
      return;
    }

    setError('');
    setMessage('');
    setPendingBusy('resend');

    try {
      await authApi.resendEmailChange({ email: user.pending_email });
      setMessage(t('profile.emailChange.resent'));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('email_change_resend_failed', { message: text });
      setError(text);
    } finally {
      setPendingBusy('');
    }
  }

  async function handleCancelPendingEmail() {
    if (!user) {
      return;
    }

    setError('');
    setMessage('');
    setPendingBusy('cancel');

    try {
      await updateProfile({
        name: user.name,
        email: user.email,
        bio: user.bio || null,
        github_username: user.github_username || null,
        ...contactValuesFromUser(user),
      });
      setMessage(t('profile.emailChange.cancelled'));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('email_change_cancel_failed', { message: text });
      setError(text);
    } finally {
      setPendingBusy('');
    }
  }

  if (!user) {
    return null;
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('profile.title')}
        description={t('profile.description')}
      />

      <Alert type="error">{error}</Alert>
      <Alert type="success">{message}</Alert>

      <div className="panel dashboard-card profile-summary profile-summary--with-avatar">
        <Avatar user={user} name={user.name} size="lg" />
        <div className="meta-list">
          <span>{user.email}</span>
          <span>{t('common.role')}: {roleLabel(user.role, t)}</span>
          <GitHubLink username={user.github_username} />
          <Link className="button secondary" to={`/users/${user.user_id}`}>
            {t('profile.viewPublicProfile')}
          </Link>
        </div>
      </div>

      <div className="panel dashboard-card form-grid">
        <AvatarUpload
          user={user}
          upload={async (formData) => {
            const { data } = await authApi.uploadAvatar(formData);
            return data;
          }}
          onSuccess={(data) => {
            applyUser(data.user);
            setMessage(t('upload.avatarUpdated'));
          }}
        />
      </div>

      <div className="panel dashboard-card form-grid">
        <h2>{t('profile.preferences')}</h2>
        <ThemeSwitcher className="theme-switcher--profile" />
        <LanguageSwitcher className="language-switcher--profile" />
      </div>

      <form className="panel form-grid dashboard-card" onSubmit={handleSubmit}>
        <h2>{t('profile.accountDetails')}</h2>
        <Field label={t('common.name')} error={fieldErrors.name}>
          <input name="name" value={form.name} onChange={updateField} required />
        </Field>
        <Field
          label={t('common.email')}
          error={fieldErrors.email}
          hint={t('profile.emailChange.hint')}
        >
          <input name="email" type="email" value={form.email} onChange={updateField} required />
        </Field>
        {user.pending_email ? (
          <div className="subpanel pending-email-notice">
            <p>
              {t('profile.emailChange.pending', { email: user.pending_email })}
            </p>
            <div className="button-row">
              <button
                className="button secondary"
                type="button"
                onClick={handleResendPendingEmail}
                disabled={Boolean(pendingBusy)}
              >
                {pendingBusy === 'resend'
                  ? t('profile.emailChange.resending')
                  : t('profile.emailChange.resend')}
              </button>
              <button
                className="button secondary"
                type="button"
                onClick={handleCancelPendingEmail}
                disabled={Boolean(pendingBusy)}
              >
                {pendingBusy === 'cancel'
                  ? t('profile.emailChange.cancelling')
                  : t('profile.emailChange.cancel')}
              </button>
            </div>
          </div>
        ) : null}
        <Field label={t('profile.setup.bio')} error={fieldErrors.bio} hint={t('profile.setup.bioHint')}>
          <textarea
            name="bio"
            value={form.bio}
            onChange={updateField}
            rows={4}
            maxLength={500}
          />
        </Field>
        <Field
          label={t('profile.setup.github')}
          error={fieldErrors.github_username}
          hint={t('profile.setup.githubHint')}
        >
          <input
            name="github_username"
            value={form.github_username}
            onChange={updateField}
            placeholder={t('profile.setup.githubPlaceholder')}
          />
        </Field>
        <GitHubLink username={normalizeGithubInput(form.github_username)} />

        <h2>{t('profile.contacts.title')}</h2>
        <ContactFields
          values={form}
          onChange={updateContactField}
          errors={fieldErrors}
        />

        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? t('common.saving') : t('common.save')}
        </button>
      </form>

      <SecuritySettings />

      <div className="panel dashboard-card form-grid">
        <h2>{t('profile.logout')}</h2>
        <p className="muted">{t('profile.logoutHint')}</p>
        <button
          className="button danger"
          type="button"
          onClick={() => {
            logout();
            navigate('/login');
          }}
        >
          {t('profile.logout')}
        </button>
      </div>
    </section>
  );
}

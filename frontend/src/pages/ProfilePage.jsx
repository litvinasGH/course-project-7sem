import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Avatar from '../components/Avatar.jsx';
import AvatarUpload from '../components/AvatarUpload.jsx';
import Field from '../components/Field.jsx';
import GitHubLink from '../components/GitHubLink.jsx';
import { authApi } from '../api/endpoints';
import LanguageSwitcher from '../components/LanguageSwitcher.jsx';
import ThemeSwitcher from '../components/ThemeSwitcher.jsx';
import { PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import ContactFields, { contactValuesFromUser, hasContactMethod } from '../components/ContactFields.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { roleLabel } from '../utils/labels';
import { normalizeGithubInput } from '../utils/github';
import { createValidators, collectErrors, hasErrors } from '../utils/validation';
import { logger } from '../utils/logger';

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
    current_password: '',
    new_password: '',
    confirm_password: '',
    contact_phone: '',
    contact_telegram: '',
    contact_other: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) {
      return;
    }

    setForm({
      name: user.name || '',
      email: user.email || '',
      bio: user.bio || '',
      github_username: user.github_username || '',
      current_password: '',
      new_password: '',
      confirm_password: '',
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

    const wantsPasswordChange = Boolean(form.new_password || form.current_password || form.confirm_password);
    const githubUsername = normalizeGithubInput(form.github_username);

    const nextErrors = collectErrors({
      name: validators.validateName(form.name),
      email: validators.validateEmail(form.email),
      bio: validateBio(form.bio),
      github_username: validateGithubUsername(form.github_username),
      current_password: wantsPasswordChange ? validators.validatePassword(form.current_password) : '',
      new_password: wantsPasswordChange ? validators.validatePassword(form.new_password) : '',
      confirm_password: wantsPasswordChange
        ? validators.validatePasswordMatch(form.new_password, form.confirm_password)
        : '',
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        bio: form.bio.trim() || null,
        github_username: githubUsername || null,
        contact_phone: form.contact_phone.trim() || null,
        contact_telegram: form.contact_telegram.trim() || null,
        contact_other: form.contact_other.trim() || null,
      };

      if (!hasContactMethod({ ...payload, email: payload.email })) {
        setError(t('vacancy.contactRequired'));
        setSubmitting(false);
        return;
      }

      if (wantsPasswordChange) {
        payload.current_password = form.current_password;
        payload.new_password = form.new_password;
        payload.confirm_password = form.confirm_password;
      }

      await updateProfile(payload);
      setForm((current) => ({
        ...current,
        current_password: '',
        new_password: '',
        confirm_password: '',
      }));
      setMessage(t('profile.updated'));
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('profile_update_failed', { message: text });
      setError(text);
    } finally {
      setSubmitting(false);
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
        <Field label={t('common.email')} error={fieldErrors.email}>
          <input name="email" type="email" value={form.email} onChange={updateField} required />
        </Field>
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

        <h2>{t('profile.changePassword')}</h2>
        <p className="muted">{t('profile.passwordKeepHint')}</p>

        <Field label={t('profile.currentPassword')} error={fieldErrors.current_password}>
          <input
            name="current_password"
            type="password"
            value={form.current_password}
            onChange={updateField}
            autoComplete="current-password"
          />
        </Field>
        <Field label={t('profile.newPassword')} error={fieldErrors.new_password} hint={t('auth.register.passwordHint')}>
          <input
            name="new_password"
            type="password"
            value={form.new_password}
            onChange={updateField}
            autoComplete="new-password"
          />
        </Field>
        <Field label={t('profile.confirmPassword')} error={fieldErrors.confirm_password}>
          <input
            name="confirm_password"
            type="password"
            value={form.confirm_password}
            onChange={updateField}
            autoComplete="new-password"
          />
        </Field>

        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? t('common.saving') : t('common.save')}
        </button>
      </form>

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

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Avatar from '../components/Avatar.jsx';
import AvatarUpload from '../components/AvatarUpload.jsx';
import Field from '../components/Field.jsx';
import RoleSelectCards from '../components/RoleSelectCards.jsx';
import { PageHeader } from '../components/StateBlock.jsx';
import { authApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import ContactFields, { contactValuesFromUser, hasContactMethod } from '../components/ContactFields.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { createValidators, collectErrors, hasErrors } from '../utils/validation';
import { logger } from '../utils/logger';

const GITHUB_USERNAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

function normalizeGithubInput(value) {
  const trimmed = String(value || '').trim();

  if (!trimmed) {
    return '';
  }

  const urlMatch = trimmed.match(/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)/i);

  if (urlMatch) {
    return urlMatch[1];
  }

  return trimmed.replace(/^@/, '');
}

export default function ProfileSetupPage() {
  const { user, completeOnboarding, applyUser } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    bio: '',
    github_username: '',
    role: 'CANDIDATE',
    contact_phone: '',
    contact_telegram: '',
    contact_other: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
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
      role: 'CANDIDATE',
      ...contactValuesFromUser(user),
    });
  }, [user]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  function updateRole(role) {
    setForm((current) => ({ ...current, role }));
    setFieldErrors((current) => ({ ...current, role: '' }));
  }

  function updateContactField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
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

  function validateBio(value) {
    if (value.length > 500) {
      return t('profile.setup.bioTooLong');
    }

    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const githubUsername = normalizeGithubInput(form.github_username);

    const nextErrors = collectErrors({
      name: validators.validateName(form.name),
      email: validators.validateEmail(form.email),
      bio: validateBio(form.bio),
      github_username: validateGithubUsername(form.github_username),
      role: form.role ? '' : t('profile.setup.roleRequired'),
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      bio: form.bio.trim() || null,
      github_username: githubUsername || null,
      role: form.role,
      contact_phone: form.contact_phone.trim() || null,
      contact_telegram: form.contact_telegram.trim() || null,
      contact_other: form.contact_other.trim() || null,
    };

    if (!hasContactMethod(payload)) {
      setError(t('vacancy.contactRequired'));
      return;
    }

    setSubmitting(true);

    try {
      const updatedUser = await completeOnboarding(payload);
      navigate(homePathForUser(updatedUser), { replace: true });
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('profile_setup_failed', { message: text });
      setError(text);
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return null;
  }

  const githubProfileUrl = form.github_username
    ? `https://github.com/${normalizeGithubInput(form.github_username)}`
    : null;

  return (
    <section className="onboarding-page stack">
      <PageHeader
        title={t('profile.setup.title')}
        description={t('profile.setup.description')}
      />

      <Alert type="error">{error}</Alert>

      <div className="panel dashboard-card onboarding-summary">
        <Avatar user={user} name={user.name} size="lg" />
        <div className="onboarding-summary-copy">
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
          <p className="muted onboarding-summary-note">{t('profile.setup.prefillNote')}</p>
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
            setForm((current) => ({
              ...current,
              name: data.user.name || current.name,
              email: data.user.email || current.email,
            }));
          }}
        />
      </div>

      <form className="panel form-grid dashboard-card onboarding-form" onSubmit={handleSubmit}>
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
            autoComplete="username"
          />
        </Field>
        {githubProfileUrl ? (
          <p className="muted">
            <a href={githubProfileUrl} target="_blank" rel="noreferrer">
              {githubProfileUrl}
            </a>
          </p>
        ) : null}

        <RoleSelectCards
          value={form.role}
          onChange={updateRole}
          error={fieldErrors.role}
          disabled={submitting}
        />

        <h2>{t('profile.contacts.title')}</h2>
        <ContactFields
          values={form}
          onChange={updateContactField}
          errors={fieldErrors}
          requiredHint
        />

        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? t('profile.setup.submitting') : t('profile.setup.submit')}
        </button>
      </form>
    </section>
  );
}

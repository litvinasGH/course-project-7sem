import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { getApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import OAuthButtons from '../components/OAuthButtons.jsx';
import { createValidators, collectErrors, hasErrors } from '../utils/validation';
import { logger } from '../utils/logger';

export default function RegisterPage() {
  const { register } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    repeatPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const nextErrors = collectErrors({
      name: validators.validateName(form.name),
      email: validators.validateEmail(form.email),
      password: validators.validatePassword(form.password),
      repeatPassword: validators.validatePasswordMatch(form.password, form.repeatPassword),
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    setLoading(true);

    try {
      const { repeatPassword, ...payload } = form;
      const result = await register(payload);

      if (result?.verificationRequired) {
        navigate('/verify-email/pending', {
          replace: true,
          state: { email: result.user?.email || form.email },
        });
        return;
      }

      navigate('/profile/setup', { replace: true });
    } catch (err) {
      const message = getApiError(err, t);
      logger.error('register_form_failed', {
        email: form.email,
        message,
      });
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <form className="panel auth-card form-grid dashboard-card" onSubmit={handleSubmit}>
        <div>
          <h1>{t('auth.register.title')}</h1>
          <p className="muted">{t('auth.register.subtitle')}</p>
        </div>
        <Alert type="error">{error}</Alert>
        <Field label={t('common.name')} error={fieldErrors.name}>
          <input name="name" value={form.name} onChange={updateField} required />
        </Field>
        <Field label={t('common.email')} error={fieldErrors.email}>
          <input name="email" type="email" value={form.email} onChange={updateField} autoComplete="email" required />
        </Field>
        <Field label={t('common.password')} error={fieldErrors.password} hint={t('auth.register.passwordHint')}>
          <input
            name="password"
            type="password"
            value={form.password}
            onChange={updateField}
            autoComplete="new-password"
            minLength={6}
            required
          />
        </Field>
        <Field label={t('auth.register.repeatPassword')} error={fieldErrors.repeatPassword}>
          <input
            name="repeatPassword"
            type="password"
            value={form.repeatPassword}
            onChange={updateField}
            autoComplete="new-password"
            required
          />
        </Field>
        <button className="button primary" type="submit" disabled={loading}>
          {loading ? t('auth.register.submitting') : t('auth.register.submit')}
        </button>
        <OAuthButtons disabled={loading} />
        <p className="muted">
          {t('auth.register.hasAccount')}{' '}
          <Link to="/login">{t('auth.register.signIn')}</Link>
        </p>
      </form>
    </section>
  );
}

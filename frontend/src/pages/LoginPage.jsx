import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { getApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth.jsx';
import { useTranslation } from '../hooks/useTranslation';
import { homePathForUser } from '../utils/roles';
import { needsOnboarding } from '../utils/onboarding';
import OAuthButtons from '../components/OAuthButtons.jsx';
import { createValidators, collectErrors, hasErrors } from '../utils/validation';
import { logger } from '../utils/logger';

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({ email: '', password: '' });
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
      email: validators.validateEmail(form.email),
      password: validators.validatePasswordRequired(form.password),
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors)) {
      return;
    }

    setLoading(true);

    try {
      const signedInUser = await login(form);
      navigate(
        needsOnboarding(signedInUser) ? '/profile/setup' : homePathForUser(signedInUser),
        { replace: true },
      );
    } catch (err) {
      const message = getApiError(err, t);
      logger.error('login_form_failed', { email: form.email, message });

      if (err.response?.status === 403 && err.response?.data?.error === 'Email address is not verified') {
        navigate('/verify-email/pending', { replace: true, state: { email: form.email } });
        return;
      }

      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <form className="panel auth-card form-grid dashboard-card" onSubmit={handleSubmit}>
        <div>
          <h1>{t('auth.login.title')}</h1>
          <p className="muted">{t('auth.login.subtitle')}</p>
        </div>
        <Alert type="error">{error}</Alert>
        <Field label={t('common.email')} error={fieldErrors.email}>
          <input
            name="email"
            type="email"
            value={form.email}
            onChange={updateField}
            autoComplete="email"
            required
          />
        </Field>
        <Field label={t('common.password')} error={fieldErrors.password}>
          <input
            name="password"
            type="password"
            value={form.password}
            onChange={updateField}
            autoComplete="current-password"
            required
          />
        </Field>
        <button className="button primary" type="submit" disabled={loading}>
          {loading ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
        <p className="muted">
          <Link to="/forgot-password">{t('auth.login.forgotPassword')}</Link>
        </p>
        <OAuthButtons disabled={loading} />
        <p className="muted">
          {t('auth.login.noAccount')}{' '}
          <Link to="/register">{t('auth.login.createOne')}</Link>
        </p>
      </form>
    </section>
  );
}

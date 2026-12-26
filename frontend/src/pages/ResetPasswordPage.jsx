import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { PASSWORD_MIN_LENGTH, createValidators, collectErrors, hasErrors } from '../utils/validation';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({ password: '', repeatPassword: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const token = searchParams.get('token');

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    const nextErrors = collectErrors({
      password: validators.validatePassword(form.password),
      repeatPassword: validators.validatePasswordMatch(form.password, form.repeatPassword),
    });

    setFieldErrors(nextErrors);

    if (hasErrors(nextErrors) || !token) {
      if (!token) {
        setError(t('auth.reset.missingToken'));
      }
      return;
    }

    setLoading(true);

    try {
      const { data } = await authApi.resetPassword({
        token,
        password: form.password,
      });
      setMessage(data.message || t('auth.reset.success'));
      setTimeout(() => navigate('/login', { replace: true }), 1500);
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <form className="panel auth-card form-grid dashboard-card" onSubmit={handleSubmit}>
        <div>
          <h1>{t('auth.reset.title')}</h1>
          <p className="muted">{t('auth.reset.subtitle')}</p>
        </div>
        <Alert type="error">{error}</Alert>
        <Alert type="success">{message}</Alert>
        <Field
          label={t('common.password')}
          error={fieldErrors.password}
          hint={t('auth.register.passwordHint')}
        >
          <input
            name="password"
            type="password"
            value={form.password}
            onChange={updateField}
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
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
          {loading ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </button>
        <p className="muted">
          <Link to="/login">{t('auth.forgot.backToLogin')}</Link>
        </p>
      </form>
    </section>
  );
}

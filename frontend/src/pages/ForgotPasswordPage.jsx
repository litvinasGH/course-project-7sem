import { useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const { data } = await authApi.forgotPassword({ email });
      setMessage(data.message || t('auth.forgot.success'));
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
          <h1>{t('auth.forgot.title')}</h1>
          <p className="muted">{t('auth.forgot.subtitle')}</p>
        </div>
        <Alert type="error">{error}</Alert>
        <Alert type="success">{message}</Alert>
        <Field label={t('common.email')}>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </Field>
        <button className="button primary" type="submit" disabled={loading}>
          {loading ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
        </button>
        <p className="muted">
          <Link to="/login">{t('auth.forgot.backToLogin')}</Link>
        </p>
      </form>
    </section>
  );
}

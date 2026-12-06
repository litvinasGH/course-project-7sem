import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { getApiError } from '../api/client';
import { authApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';

export default function VerifyEmailPendingPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleResend(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const { data } = await authApi.resendVerification({ email });
      setMessage(data.message || t('auth.verify.resendSuccess'));
    } catch (err) {
      setError(getApiError(err, t));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-page">
      <form className="panel auth-card form-grid dashboard-card" onSubmit={handleResend}>
        <div>
          <h1>{t('auth.verify.pendingTitle')}</h1>
          <p className="muted">{t('auth.verify.pendingDescription')}</p>
        </div>
        <Alert type="error">{error}</Alert>
        <Alert type="success">{message}</Alert>
        <Field label={t('common.email')}>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <button className="button primary" type="submit" disabled={loading}>
          {loading ? t('auth.verify.resending') : t('auth.verify.resend')}
        </button>
        <p className="muted">
          <Link to="/login">{t('auth.verify.backToLogin')}</Link>
        </p>
      </form>
    </section>
  );
}

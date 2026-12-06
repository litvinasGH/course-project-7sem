import { useCallback, useEffect, useRef, useState } from 'react';
import { checkBackendHealth } from '../api/health';
import { useTranslation } from '../hooks/useTranslation';
import { logger } from '../utils/logger';

const RETRY_COOLDOWN_MS = 3000;

export default function BackendHealthGate({ children }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('checking');
  const [retrying, setRetrying] = useState(false);
  const lastAttemptRef = useRef(0);
  const mountedRef = useRef(true);

  const runCheck = useCallback(async () => {
    const now = Date.now();

    if (now - lastAttemptRef.current < RETRY_COOLDOWN_MS) {
      return;
    }

    lastAttemptRef.current = now;

    if (mountedRef.current) {
      setRetrying(true);
    }

    try {
      const healthy = await checkBackendHealth();

      if (!mountedRef.current) {
        return;
      }

      setStatus(healthy ? 'ok' : 'down');
    } catch (err) {
      logger.warn('backend_health_check_failed', { message: err?.message });

      if (mountedRef.current) {
        setStatus('down');
      }
    } finally {
      if (mountedRef.current) {
        setRetrying(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    runCheck();

    return () => {
      mountedRef.current = false;
    };
  }, [runCheck]);

  if (status === 'ok') {
    return children;
  }

  const isChecking = status === 'checking' || (retrying && status !== 'down');

  return (
    <div className="backend-health-screen" role="alert">
      <div className="backend-health-panel panel">
        <h1>{isChecking ? t('health.checkingTitle') : t('health.unavailableTitle')}</h1>
        <p className="muted">
          {isChecking ? t('health.checkingDescription') : t('health.unavailableDescription')}
        </p>
        {!isChecking ? (
          <button
            className="button primary"
            type="button"
            onClick={runCheck}
            disabled={retrying}
          >
            {retrying ? t('health.retrying') : t('health.retry')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

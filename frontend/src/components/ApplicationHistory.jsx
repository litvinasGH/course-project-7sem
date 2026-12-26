import { useTranslation } from '../hooks/useTranslation';
import { formatDateTime } from '../utils/data';
import { statusLabel } from '../utils/labels';

export default function ApplicationHistory({ history = [], locale }) {
  const { t } = useTranslation();

  if (!history.length) {
    return null;
  }

  return (
    <div className="stack compact-stack application-history">
      <h3>{t('applications.historyTitle')}</h3>
      <ol className="meta-list">
        {history.map((event) => (
          <li key={event.event_id}>
            <strong>{t(`applications.historyEvents.${event.type}`)}</strong>
            {event.from_status || event.to_status ? (
              <span>
                {' · '}
                {event.from_status ? statusLabel(event.from_status, t) : ''}
                {' → '}
                {event.to_status ? statusLabel(event.to_status, t) : ''}
              </span>
            ) : null}
            <span>
              {' · '}
              {formatDateTime(event.created_at, locale) || t('common.invalidDate')}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

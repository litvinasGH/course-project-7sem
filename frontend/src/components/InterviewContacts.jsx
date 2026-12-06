import { useTranslation } from '../hooks/useTranslation';

function ContactPanel({ title, contacts }) {
  const { t } = useTranslation();

  const items = contacts
    ? [
      contacts.email ? { label: t('common.email'), value: contacts.email, href: `mailto:${contacts.email}` } : null,
      contacts.telegram ? { label: t('profile.contacts.telegram'), value: contacts.telegram } : null,
      contacts.phone ? { label: t('profile.contacts.phone'), value: contacts.phone, href: `tel:${contacts.phone}` } : null,
      contacts.other ? { label: t('profile.contacts.other'), value: contacts.other } : null,
    ].filter(Boolean)
    : [];

  return (
    <div className="subpanel">
      <h3>{title}</h3>
      {items.length ? (
        <div className="meta-list contact-list">
          {items.map((item) => (
            <span key={`${item.label}-${item.value}`}>
              <strong>{item.label}:</strong>{' '}
              {item.href ? <a href={item.href}>{item.value}</a> : item.value}
            </span>
          ))}
        </div>
      ) : (
        <p className="muted">{t('profile.contacts.none')}</p>
      )}
    </div>
  );
}

export default function InterviewContacts({
  candidateContacts,
  interviewerContacts,
  hideCandidate = false,
  hideInterviewer = false,
}) {
  const { t } = useTranslation();

  if (hideCandidate && hideInterviewer) {
    return null;
  }

  return (
    <div className="split-grid">
      {!hideCandidate ? (
        <ContactPanel title={t('interviews.candidateContacts')} contacts={candidateContacts} />
      ) : null}
      {!hideInterviewer ? (
        <ContactPanel title={t('interviews.interviewerContacts')} contacts={interviewerContacts} />
      ) : null}
    </div>
  );
}

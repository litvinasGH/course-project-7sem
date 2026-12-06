import Field from './Field.jsx';
import { useTranslation } from '../hooks/useTranslation';

export default function ContactFields({
  values,
  onChange,
  errors = {},
  requiredHint = false,
}) {
  const { t } = useTranslation();

  function updateField(event) {
    onChange(event.target.name, event.target.value);
  }

  return (
    <>
      {requiredHint ? (
        <p className="muted">{t('profile.contacts.requiredHint')}</p>
      ) : null}
      <Field label={t('profile.contacts.telegram')} error={errors.contact_telegram}>
        <input
          name="contact_telegram"
          value={values.contact_telegram || ''}
          onChange={updateField}
          placeholder={t('profile.contacts.telegramPlaceholder')}
        />
      </Field>
      <Field label={t('profile.contacts.phone')} error={errors.contact_phone}>
        <input
          name="contact_phone"
          value={values.contact_phone || ''}
          onChange={updateField}
          placeholder={t('profile.contacts.phonePlaceholder')}
        />
      </Field>
      <Field label={t('profile.contacts.other')} error={errors.contact_other}>
        <input
          name="contact_other"
          value={values.contact_other || ''}
          onChange={updateField}
          placeholder={t('profile.contacts.otherPlaceholder')}
        />
      </Field>
      <p className="muted">{t('profile.contacts.emailNote')}</p>
    </>
  );
}

export function hasContactMethod(userOrContacts) {
  if (!userOrContacts) {
    return false;
  }

  const contacts = userOrContacts.contacts || userOrContacts;

  return Boolean(
    String(userOrContacts.email || contacts.email || '').trim()
    || String(contacts.phone || userOrContacts.contact_phone || '').trim()
    || String(contacts.telegram || userOrContacts.contact_telegram || '').trim()
    || String(contacts.other || userOrContacts.contact_other || '').trim(),
  );
}

export function contactValuesFromUser(user) {
  return {
    contact_phone: user?.contacts?.phone || user?.contact_phone || '',
    contact_telegram: user?.contacts?.telegram || user?.contact_telegram || '',
    contact_other: user?.contacts?.other || user?.contact_other || '',
  };
}

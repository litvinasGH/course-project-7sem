import Field from './Field.jsx';
import TagChips from './TagChips.jsx';
import { useTranslation } from '../hooks/useTranslation';

const STATUS_OPTIONS = ['OPEN', 'PAUSED', 'CLOSED', 'ARCHIVED'];

export function vacancyFormFromVacancy(vacancy) {
  return {
    title: vacancy?.title || '',
    description: vacancy?.description || '',
    requirements: vacancy?.requirements || '',
    role_position: vacancy?.role_position || '',
    status: vacancy?.status ? String(vacancy.status).toUpperCase() : 'OPEN',
    tags: vacancy?.tags?.map((tag) => tag.name) || [],
    contact_email: vacancy?.contacts?.email || '',
    contact_phone: vacancy?.contacts?.phone || '',
    contact_telegram: vacancy?.contacts?.telegram || '',
    contact_other: vacancy?.contacts?.other || '',
  };
}

export function vacancyFormToPayload(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim() || null,
    requirements: form.requirements.trim() || null,
    role_position: form.role_position.trim() || null,
    status: form.status,
    tags: form.tags,
    contact_email: form.contact_email.trim() || null,
    contact_phone: form.contact_phone.trim() || null,
    contact_telegram: form.contact_telegram.trim() || null,
    contact_other: form.contact_other.trim() || null,
  };
}

export default function VacancyForm({
  form,
  allTags,
  onChange,
  onToggleTag,
  idPrefix = 'vacancy',
}) {
  const { t } = useTranslation();

  function updateField(event) {
    onChange({ ...form, [event.target.name]: event.target.value });
  }

  return (
    <>
      <Field label={t('common.title')}>
        <input
          id={`${idPrefix}-title`}
          name="title"
          value={form.title}
          onChange={updateField}
          required
        />
      </Field>
      <Field label={t('vacancy.rolePosition')}>
        <input
          name="role_position"
          value={form.role_position}
          onChange={updateField}
          placeholder={t('vacancy.rolePositionPlaceholder')}
        />
      </Field>
      <Field label={t('common.description')}>
        <textarea
          name="description"
          value={form.description}
          onChange={updateField}
          rows={3}
        />
      </Field>
      <Field label={t('vacancy.requirements')}>
        <textarea
          name="requirements"
          value={form.requirements}
          onChange={updateField}
          rows={4}
          placeholder={t('vacancy.requirementsPlaceholder')}
        />
      </Field>
      <Field label={t('common.status')}>
        <select name="status" value={form.status} onChange={updateField}>
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status.toLowerCase()}`)}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <p className="field-label">{t('vacancies.tagsFilter')}</p>
        <TagChips
          tags={allTags}
          selected={form.tags}
          onToggle={onToggleTag}
          allowCustom
        />
      </div>
      <Field label={t('vacancy.contactEmail')}>
        <input name="contact_email" type="email" value={form.contact_email} onChange={updateField} />
      </Field>
      <Field label={t('vacancy.contactPhone')}>
        <input name="contact_phone" value={form.contact_phone} onChange={updateField} />
      </Field>
      <Field label={t('vacancy.contactTelegram')}>
        <input name="contact_telegram" value={form.contact_telegram} onChange={updateField} />
      </Field>
      <Field label={t('vacancy.contactOther')}>
        <input name="contact_other" value={form.contact_other} onChange={updateField} />
      </Field>
    </>
  );
}

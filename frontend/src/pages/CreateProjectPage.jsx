import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Alert from '../components/Alert.jsx';
import Field from '../components/Field.jsx';
import { PageHeader } from '../components/StateBlock.jsx';
import { getApiError } from '../api/client';
import { projectApi } from '../api/endpoints';
import { useTranslation } from '../hooks/useTranslation';
import { createValidators } from '../utils/validation';
import { logger } from '../utils/logger';

export default function CreateProjectPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const validators = useMemo(() => createValidators(t), [t]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const nextErrors = {
      name: validators.validateName(form.name),
    };

    setFieldErrors(nextErrors);

    if (nextErrors.name) {
      return;
    }

    setSubmitting(true);
    logger.action('project_create_submit', { name: form.name });

    try {
      const { data } = await projectApi.create(form);
      navigate(`/projects/${data.project.project_id}`);
    } catch (err) {
      const text = getApiError(err, t);
      logger.error('project_create_failed', { name: form.name, message: text });
      setError(text);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('projects.new.title')}
        description={t('projects.new.description')}
        actions={<Link className="button secondary" to="/projects">{t('projects.new.back')}</Link>}
      />

      <Alert type="error">{error}</Alert>

      <form className="panel form-grid dashboard-card" onSubmit={handleSubmit}>
        <Field label={t('projects.new.name')} error={fieldErrors.name}>
          <input name="name" value={form.name} onChange={updateField} required />
        </Field>
        <Field label={t('common.description')} hint={t('projects.new.descriptionHint')}>
          <textarea name="description" value={form.description} onChange={updateField} rows={4} />
        </Field>
        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? t('common.creating') : t('projects.new.submit')}
        </button>
      </form>
    </section>
  );
}

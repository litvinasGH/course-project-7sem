import { useTranslation } from '../hooks/useTranslation';

export function LoadingState({ children }) {
  const { t } = useTranslation();

  return (
    <div className="state-block">
      {children ?? t('common.loading')}
    </div>
  );
}

export function EmptyState({ title, children }) {
  const { t } = useTranslation();

  return (
    <div className="state-block">
      <strong>{title ?? t('common.emptyTitle')}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

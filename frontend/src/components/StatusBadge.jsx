import { statusLabel } from '../utils/labels';
import { useTranslation } from '../hooks/useTranslation';

export default function StatusBadge({ children, status, tone = '' }) {
  const { t } = useTranslation();
  const label = children || statusLabel(status, t);
  const className = tone ? `status-badge status-badge--${tone}` : 'status-badge';

  return <span className={className}>{label}</span>;
}

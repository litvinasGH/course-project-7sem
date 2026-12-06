import { statusLabel } from '../utils/labels';
import { useTranslation } from '../hooks/useTranslation';

export default function StatusBadge({ children, status }) {
  const { t } = useTranslation();
  const label = children || statusLabel(status, t);

  return <span className="status-badge">{label}</span>;
}

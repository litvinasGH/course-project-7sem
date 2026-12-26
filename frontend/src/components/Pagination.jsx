import { getPaginationRange, getNextOffset, getPreviousOffset } from '../utils/pagination';
import { useTranslation } from '../hooks/useTranslation';

export default function Pagination({ pagination, onChange, disabled = false }) {
  const { t } = useTranslation();
  const range = getPaginationRange(pagination);

  if (!range.total) {
    return null;
  }

  const hasPrevious = range.offset > 0;
  const hasNext = range.hasMore;

  return (
    <nav className="pagination" aria-label={t('common.pagination')}>
      <span className="muted">
        {t('common.paginationRange', {
          from: range.from,
          to: range.to,
          total: range.total,
        })}
      </span>
      <div className="button-row">
        <button
          className="button secondary"
          type="button"
          onClick={() => onChange(getPreviousOffset(pagination))}
          disabled={disabled || !hasPrevious}
        >
          {t('common.previous')}
        </button>
        <button
          className="button secondary"
          type="button"
          onClick={() => onChange(getNextOffset(pagination))}
          disabled={disabled || !hasNext}
        >
          {t('common.next')}
        </button>
      </div>
    </nav>
  );
}

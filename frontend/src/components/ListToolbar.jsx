import Field from './Field.jsx';
import TagChips from './TagChips.jsx';
import { useTranslation } from '../hooks/useTranslation';

export default function ListToolbar({
  searchValue,
  onSearchChange,
  sortValue,
  onSortChange,
  sortOptions,
  tags = [],
  selectedTags = [],
  onToggleTag,
  searchPlaceholder,
}) {
  const { t } = useTranslation();

  return (
    <div className="panel dashboard-card list-toolbar form-grid">
      <Field label={t('common.search')}>
        <input
          type="search"
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchPlaceholder || t('common.searchPlaceholder')}
        />
      </Field>
      <Field label={t('common.sort')}>
        <select value={sortValue} onChange={(event) => onSortChange(event.target.value)}>
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      {tags.length ? (
        <div>
          <p className="field-label">{t('vacancies.tagsFilter')}</p>
          <TagChips
            tags={tags}
            selected={selectedTags}
            onToggle={onToggleTag}
          />
        </div>
      ) : null}
    </div>
  );
}

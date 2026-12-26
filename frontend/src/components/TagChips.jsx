import { useState } from 'react';
import { formatTagLabel } from '../utils/tags';
import { useTranslation } from '../hooks/useTranslation';

function tagName(tag) {
  return typeof tag === 'string' ? tag : (tag?.name || tag?.slug || '');
}

export function TagBadge({ tag, onClick, active = false }) {
  const name = tagName(tag);
  const label = formatTagLabel(tag);

  if (onClick) {
    return (
      <button
        type="button"
        className={`tag-chip ${active ? 'tag-chip--active' : ''}`}
        onClick={() => onClick(name)}
      >
        {label}
      </button>
    );
  }

  return <span className="tag-chip tag-chip--static">{label}</span>;
}

export default function TagChips({
  tags,
  selected = [],
  onToggle,
  emptyLabel,
  allowCustom = false,
}) {
  const { t } = useTranslation();
  const [customTag, setCustomTag] = useState('');
  const tagList = Array.isArray(tags) ? tags : [];
  const knownNames = new Set(tagList.map(tagName).filter(Boolean));
  const extraSelected = selected.filter((name) => name && !knownNames.has(name));

  function submitCustomTag(event) {
    event.preventDefault();
    const value = customTag.trim();

    if (!value) {
      return;
    }

    if (!selected.includes(value)) {
      onToggle?.(value);
    }

    setCustomTag('');
  }

  if (!tagList.length && !extraSelected.length && !allowCustom) {
    return emptyLabel ? <p className="muted">{emptyLabel}</p> : null;
  }

  return (
    <div className="tag-selector">
      {tagList.length || extraSelected.length ? (
        <div className="tag-chip-list">
          {tagList.map((tag) => (
            <TagBadge
              key={tagName(tag)}
              tag={tag}
              active={selected.includes(tagName(tag))}
              onClick={onToggle}
            />
          ))}
          {extraSelected.map((name) => (
            <TagBadge
              key={`selected-${name}`}
              tag={name}
              active
              onClick={onToggle}
            />
          ))}
        </div>
      ) : emptyLabel ? (
        <p className="muted">{emptyLabel}</p>
      ) : null}
      {allowCustom ? (
        <form className="tag-custom-form" onSubmit={submitCustomTag}>
          <input
            type="text"
            value={customTag}
            onChange={(event) => setCustomTag(event.target.value)}
            maxLength={120}
            placeholder={t('common.tagPlaceholder')}
            aria-label={t('common.tagPlaceholder')}
          />
          <button className="button secondary" type="submit" disabled={!customTag.trim()}>
            {t('common.addTag')}
          </button>
        </form>
      ) : null}
    </div>
  );
}

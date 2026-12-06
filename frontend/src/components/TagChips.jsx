import { formatTagLabel } from '../utils/tags';

export function TagBadge({ tag, onClick, active = false }) {
  const name = typeof tag === 'string' ? tag : tag?.name;
  const label = typeof tag === 'string' ? formatTagLabel(tag) : (tag?.label || formatTagLabel(tag?.name));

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

export default function TagChips({ tags, selected = [], onToggle, emptyLabel }) {
  if (!tags?.length) {
    return emptyLabel ? <p className="muted">{emptyLabel}</p> : null;
  }

  return (
    <div className="tag-chip-list">
      {tags.map((tag) => (
        <TagBadge
          key={typeof tag === 'string' ? tag : tag.name}
          tag={tag}
          active={selected.includes(typeof tag === 'string' ? tag : tag.name)}
          onClick={onToggle}
        />
      ))}
    </div>
  );
}

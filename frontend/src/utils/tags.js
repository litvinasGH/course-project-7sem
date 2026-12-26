export function formatTagLabel(tag) {
  if (tag && typeof tag === 'object') {
    const label = tag.label || tag.display_name;

    if (label) {
      return String(label);
    }

    return formatTagLabel(tag.name || tag.slug);
  }

  return String(tag ?? '').trim();
}

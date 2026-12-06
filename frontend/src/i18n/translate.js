function getNestedValue(source, key) {
  return key.split('.').reduce((current, part) => {
    if (current == null) {
      return undefined;
    }

    return current[part];
  }, source);
}

function interpolate(template, params) {
  if (!params) {
    return template;
  }

  return String(template).replace(/\{\{(\w+)\}\}/g, (_, name) => (
    params[name] != null ? String(params[name]) : ''
  ));
}

export function createTranslator(messages) {
  return function t(key, params) {
    const value = getNestedValue(messages, key);

    if (value == null) {
      return key;
    }

    if (typeof value !== 'string') {
      return key;
    }

    return interpolate(value, params);
  };
}

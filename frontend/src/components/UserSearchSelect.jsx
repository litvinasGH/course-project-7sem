import { useEffect, useId, useRef, useState } from 'react';
import { getApiError } from '../api/client';
import { userApi } from '../api/endpoints';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useTranslation } from '../hooks/useTranslation';
import { asArray } from '../utils/data';
import { roleLabel } from '../utils/labels';

function formatUserLabel(user) {
  if (!user) {
    return '';
  }

  return `${user.name} (${user.email})`;
}

export default function UserSearchSelect({
  label,
  placeholder,
  value = null,
  onChange,
  roleFilter = null,
  error = '',
  hint,
  disabled = false,
  id: idProp,
}) {
  const { t } = useTranslation();
  const autoId = useId();
  const inputId = idProp || autoId;
  const listId = `${inputId}-listbox`;
  const rootRef = useRef(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const debouncedQuery = useDebouncedValue(query, 300);
  const resolvedPlaceholder = placeholder ?? t('userSearch.placeholder');
  const resolvedHint = hint ?? t('userSearch.hint');

  useEffect(() => {
    if (!value) {
      return;
    }

    setQuery(formatUserLabel(value));
  }, [value]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function runSearch() {
      if (!open || debouncedQuery.trim().length < 2) {
        setResults([]);
        setSearchError('');
        return;
      }

      if (value && debouncedQuery === formatUserLabel(value)) {
        return;
      }

      setLoading(true);
      setSearchError('');

      try {
        const { data } = await userApi.search({
          q: debouncedQuery.trim(),
          role: roleFilter || undefined,
          limit: 12,
        });

        if (active) {
          setResults(asArray(data.users));
          setActiveIndex(-1);
        }
      } catch (err) {
        if (active) {
          setResults([]);
          setSearchError(getApiError(err, t));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    runSearch();

    return () => {
      active = false;
    };
  }, [debouncedQuery, open, roleFilter, value, t]);

  function selectUser(user) {
    onChange?.(user);
    setQuery(formatUserLabel(user));
    setOpen(false);
    setResults([]);
    setActiveIndex(-1);
  }

  function clearSelection() {
    onChange?.(null);
    setQuery('');
    setResults([]);
    setOpen(false);
  }

  function handleInputChange(event) {
    const next = event.target.value;
    setQuery(next);
    setOpen(true);

    if (value && next !== formatUserLabel(value)) {
      onChange?.(null);
    }
  }

  function handleKeyDown(event) {
    if (!open || !results.length) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % results.length);
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? results.length - 1 : current - 1));
    }

    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      selectUser(results[activeIndex]);
    }

    if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const showDropdown = open && debouncedQuery.trim().length >= 2;
  const displayError = error || searchError;

  return (
    <div className="user-search field" ref={rootRef}>
      {label ? <span className="user-search-label">{label}</span> : null}
      <div className={`user-search-control${disabled ? ' is-disabled' : ''}`}>
        <input
          id={inputId}
          type="search"
          className="user-search-input"
          value={query}
          onChange={handleInputChange}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          disabled={disabled}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
        />
        {value ? (
          <button
            type="button"
            className="user-search-clear"
            onClick={clearSelection}
            disabled={disabled}
            aria-label={t('common.clearSelection')}
          >
            ×
          </button>
        ) : null}
      </div>
      {resolvedHint && !displayError ? <span className="field-hint">{resolvedHint}</span> : null}
      {displayError ? <span className="field-error">{displayError}</span> : null}
      {showDropdown && (
        <ul className="user-search-dropdown" id={listId} role="listbox">
          {loading && <li className="user-search-option muted">{t('userSearch.searching')}</li>}
          {!loading && !results.length && (
            <li className="user-search-option muted">{t('userSearch.empty')}</li>
          )}
          {!loading && results.map((user, index) => (
            <li key={user.user_id}>
              <button
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                className={`user-search-option${index === activeIndex ? ' is-active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectUser(user)}
              >
                <span className="user-search-option-name">{user.name}</span>
                <span className="user-search-option-meta">
                  {user.email}
                  {' · '}
                  {roleLabel(user.role, t)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

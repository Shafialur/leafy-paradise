import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { LoaderCircle, Search } from 'lucide-react';
import useApi from '../hooks/useApi';
import useDebounced from '../hooks/useDebounced';
import PlantImage from './PlantImage';
import { rupees } from '../lib/format';

/** Live search: suggestions appear as you type, Enter opens the full results page. */
export default function SearchBar({ autoFocus = false, className = '' }) {
  const id = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const term = useDebounced(query.trim(), 250);
  const searching = term.length >= 2;
  const { data, loading } = useApi(searching ? '/products' : null, { search: term, limit: 5 });
  const results = data?.products || [];
  // The last row ("see all results") is one more option after the plants.
  const optionCount = results.length + 1;

  useEffect(() => setActive(-1), [term]);

  // Leaving the page closes the list and clears the box.
  useEffect(() => {
    setOpen(false);
    setQuery('');
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  function go(path) {
    setOpen(false);
    inputRef.current?.blur();
    navigate(path);
  }

  function goToResults() {
    const q = query.trim();
    if (q) go(`/search?q=${encodeURIComponent(q)}`);
  }

  function onSubmit(event) {
    event.preventDefault();
    if (open && active >= 0 && active < results.length) go(`/plant/${results[active].slug}`);
    else goToResults();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open || !searching) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => (i + 1) % optionCount);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => (i <= 0 ? optionCount - 1 : i - 1));
    }
  }

  const showList = open && searching;

  return (
    <form
      ref={boxRef}
      role="search"
      onSubmit={onSubmit}
      onBlur={(event) => {
        if (!boxRef.current?.contains(event.relatedTarget)) setOpen(false);
      }}
      className={`relative ${className}`}
    >
      <label htmlFor={id} className="visually-hidden">
        Search plants
      </label>
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        id={id}
        type="search"
        name="q"
        value={query}
        autoComplete="off"
        placeholder="Search plants, like tulsi or monstera"
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-opt-${active}` : undefined}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="field min-h-11 rounded-full py-2 pl-11 pr-4"
      />

      {showList && (
        <div
          id={`${id}-list`}
          role="listbox"
          aria-label="Plant suggestions"
          className="card absolute inset-x-0 top-full z-(--z-dropdown) mt-2 overflow-hidden p-2 shadow-float"
        >
          {loading && results.length === 0 && (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-muted">
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              Searching…
            </p>
          )}

          {!loading && results.length === 0 && (
            <p className="px-3 py-3 text-sm text-ink-2">No plants match “{term}”.</p>
          )}

          {results.map((plant, i) => (
            <button
              key={plant.id}
              id={`${id}-opt-${i}`}
              type="button"
              role="option"
              aria-selected={active === i}
              onPointerEnter={() => setActive(i)}
              onClick={() => go(`/plant/${plant.slug}`)}
              className={`flex w-full items-center gap-3 rounded-field p-2 text-left ${active === i ? 'bg-mint' : ''}`}
            >
              <PlantImage src={plant.image_url} alt="" widths={[96]} sizes="48px" className="size-12 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{plant.name}</span>
                <span className="block truncate text-sm italic text-muted">{plant.botanical_name}</span>
              </span>
              <span className="price shrink-0">{rupees(plant.selling_price)}</span>
            </button>
          ))}

          {results.length > 0 && (
            <button
              id={`${id}-opt-${results.length}`}
              type="button"
              role="option"
              aria-selected={active === results.length}
              onPointerEnter={() => setActive(results.length)}
              onClick={goToResults}
              className={`mt-1 w-full rounded-field border-t border-rule px-3 py-3 text-left text-sm font-semibold text-field ${
                active === results.length ? 'bg-mint' : ''
              }`}
            >
              See all results for “{term}”
            </button>
          )}
        </div>
      )}
    </form>
  );
}

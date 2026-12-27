import { Link, useParams, useSearchParams } from 'react-router';
import { SearchX, X } from 'lucide-react';
import useApi from '../hooks/useApi';
import useTitle from '../hooks/useTitle';
import { useCatalog } from '../context/CatalogContext';
import PageNav from '../components/PageNav';
import ProductGrid from '../components/ProductGrid';
import { EmptyState, ErrorState } from '../components/StateBlocks';
import NotFound from './NotFound';
import { plural, rupees } from '../lib/format';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];
const PAGE_SIZE = 24;
const LEVELS = ['Easy', 'Moderate', 'Expert'];

/**
 * One listing page for three routes:
 *   /plants                    mode="all"
 *   /category/:slug[/:sub]     mode="category"
 *   /search?q=                 mode="search"
 * Sort and page live in the URL, so a filtered view can be shared or reloaded.
 */
export default function CatalogPage({ mode }) {
  const { slug, sub } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, bySlug, loading: catalogLoading } = useCatalog();

  const q = (searchParams.get('q') || '').trim();
  const sort = SORTS.some((s) => s.value === searchParams.get('sort')) ? searchParams.get('sort') : 'newest';
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);

  const category = mode === 'category' ? bySlug.get(slug) : null;
  const subcategory = mode === 'category' && sub ? bySlug.get(sub) : null;

  // "Shop by need" filters from the home page: a care level and a price ceiling.
  const difficulty = LEVELS.includes(searchParams.get('difficulty')) ? searchParams.get('difficulty') : '';
  const maxPrice = Number(searchParams.get('max_price')) > 0 ? Number(searchParams.get('max_price')) : 0;

  const params = { sort, page, limit: PAGE_SIZE };
  if (difficulty) params.difficulty = difficulty;
  if (maxPrice) params.max_price = maxPrice;
  if (mode === 'category') params.category = slug;
  if (mode === 'category' && sub) params.subcategory = sub;
  if (mode === 'search') params.search = q;

  const skip = mode === 'search' && !q;
  const { data, loading, error, retry } = useApi(skip ? null : '/products', params);
  const products = data?.products;
  const total = data?.pagination.total ?? 0;
  const totalPages = data?.pagination.total_pages ?? 1;

  let title = 'All plants';
  let intro = 'Every plant in the nursery, each priced below its retail MRP.';
  if (mode === 'category') {
    title = subcategory?.name || category?.name || 'Plants';
    intro = subcategory?.description || category?.description || '';
  } else if (mode === 'search') {
    title = q ? `Results for “${q}”` : 'Search plants';
    intro = q ? '' : 'Type a plant name in the search box above, such as tulsi, palm or rose.';
  }
  if (mode === 'all' && difficulty === 'Easy') {
    title = 'Easy plants for beginners';
    intro = 'Forgiving plants that cope with a missed watering or a dim corner.';
  } else if (mode === 'all' && maxPrice) {
    title = `Plants under ${rupees(maxPrice)}`;
    intro = `Everything priced at ${rupees(maxPrice)} or less, each below its retail MRP.`;
  }
  useTitle(title);

  function updateParam(key, value, defaultValue) {
    const next = new URLSearchParams(searchParams);
    if (value === defaultValue) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    // Sorting keeps your place in the list; a new page starts from the top.
    setSearchParams(next, { state: { keepScroll: key !== 'page' } });
    if (key === 'page') window.scrollTo({ top: 0 });
  }

  // A category or subcategory slug that does not exist (once the tree has loaded).
  const badCategory = mode === 'category' && !catalogLoading && (!category || category.parent);
  const badSub = mode === 'category' && sub && !catalogLoading && (!subcategory || subcategory.parent?.slug !== slug);
  if (badCategory || badSub) return <NotFound />;

  const crumbs = [{ label: 'Home', to: '/' }, { label: 'Plants', to: '/plants' }];
  if (mode === 'category' && category) {
    crumbs.push({ label: category.name, to: `/category/${category.slug}` });
    if (subcategory) crumbs.push({ label: subcategory.name });
  } else if (mode === 'search') {
    crumbs.push({ label: 'Search' });
  }

  // Filter chips: subcategories inside a category, top-level categories everywhere else.
  const chips =
    mode === 'category' && category
      ? [
          { label: `All ${category.name.toLowerCase()}`, to: `/category/${category.slug}`, current: !sub },
          ...category.subcategories.map((s) => ({
            label: s.name,
            to: `/category/${category.slug}/${s.slug}`,
            current: s.slug === sub,
          })),
        ]
      : categories.map((c) => ({ label: c.name, to: `/category/${c.slug}`, current: false }));

  return (
    <div className="shell pb-24 pt-4 lg:pt-5">
      <PageNav crumbs={crumbs} />

      <header className="mt-2 max-w-3xl">
        <h1 className="text-page">{title}</h1>
        {intro && <p className="mt-1.5 text-ink-2">{intro}</p>}
      </header>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-rule pb-3">
        <ul className="flex flex-wrap gap-2" aria-label={mode === 'category' ? 'Subcategories' : 'Categories'}>
          {difficulty && (
            <li>
              <button type="button" className="chip" aria-pressed="true" onClick={() => updateParam('difficulty', '', '')} aria-label={`Remove the ${difficulty} care filter`}>
                {difficulty} care
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          )}
          {maxPrice > 0 && (
            <li>
              <button type="button" className="chip" aria-pressed="true" onClick={() => updateParam('max_price', '', '')} aria-label="Remove the price filter">
                Under {rupees(maxPrice)}
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          )}
          {chips.map((chip) => (
            <li key={chip.to}>
              <Link to={chip.to} className="chip" aria-current={chip.current ? 'page' : undefined} state={{ keepScroll: true }}>
                {chip.label}
              </Link>
            </li>
          ))}
        </ul>

        {!skip && (
          <div className="flex items-center gap-3">
            <p className="tabular text-sm text-muted" aria-live="polite">
              {loading && !products ? 'Loading…' : plural(total, 'plant')}
            </p>
            <label htmlFor="sort" className="visually-hidden">
              Sort plants
            </label>
            <select
              id="sort"
              className="field min-h-11 w-auto rounded-full py-2 pr-10 text-[0.9375rem] font-semibold"
              value={sort}
              onChange={(event) => updateParam('sort', event.target.value, 'newest')}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="mt-5">
        {error ? (
          <ErrorState message={error.message} onRetry={retry} />
        ) : skip ? null : products && products.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={mode === 'search' ? `No plants match “${q}”` : 'No plants here yet'}
            action={
              <Link to="/plants" className="btn btn-primary">
                Browse all plants
              </Link>
            }
          >
            {mode === 'search'
              ? 'Check the spelling, or try a common name like tulsi, rose or palm.'
              : 'New stock is added through the season. The rest of the nursery is open.'}
          </EmptyState>
        ) : (
          <ProductGrid products={products} loading={loading} skeletons={8} priorityCount={4} />
        )}
      </div>

      {totalPages > 1 && (
        <nav className="mt-12 flex items-center justify-center gap-4" aria-label="Pages">
          <button
            type="button"
            className="btn btn-quiet"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1), '1')}
          >
            Previous
          </button>
          <p className="tabular text-sm text-ink-2">
            Page {page} of {totalPages}
          </p>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={page >= totalPages}
            onClick={() => updateParam('page', String(page + 1), '1')}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, PackagePlus, PackageX, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../hooks/useApi';
import useDebounced from '../../hooks/useDebounced';
import useTitle from '../../hooks/useTitle';
import { useCatalog } from '../../context/CatalogContext';
import { useToast } from '../../context/ToastContext';
import PlantImage from '../../components/PlantImage';
import { plural, rupees } from '../../lib/format';
import ProductDrawer from './ProductDrawer';
import { ConfirmDialog, EmptyRow, ErrorRow, PageHeader, Spinner, Switch, TableSkeleton } from './ui';

const PAGE_SIZE = 50;
const SHOW = [
  { value: '', label: 'All plants' },
  { value: 'active', label: 'Active' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'low', label: 'Out or low stock' },
];
// One line per plant when the page has room for it (the header shares these columns).
// On a narrower page each plant is two short lines: the plant, then its controls.
const COLS = '@4xl:grid-cols-[minmax(0,1fr)_14rem_9.5rem_3.5rem_4rem_7rem] @4xl:gap-x-3';

export default function Products() {
  useTitle('Plants, admin');
  const toast = useToast();
  const { categories } = useCatalog();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const show = SHOW.some((s) => s.value === params.get('show')) ? params.get('show') : '';
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);

  const [search, setSearch] = useState(q);
  const term = useDebounced(search.trim(), 300);
  useEffect(() => {
    if (term === q) return;
    const next = new URLSearchParams(params);
    if (term) next.set('q', term);
    else next.delete('q');
    next.delete('page');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const { data, loading, error, retry } = useApi('/admin/products', {
    search: q || undefined,
    category: category || undefined,
    active: show === 'active' ? 'true' : show === 'hidden' ? 'false' : undefined,
    low_stock: show === 'low' ? 'true' : undefined,
    page,
    limit: PAGE_SIZE,
  });

  const [products, setProducts] = useState(null);
  useEffect(() => {
    if (data) setProducts(data.products);
  }, [data]);

  const [drawer, setDrawer] = useState({ open: false, product: null, preset: null });
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // "Add plant" on the Categories page arrives here as ?add=1&cat=..&sub=..:
  // open the form with that category already chosen, then tidy the address.
  useEffect(() => {
    if (params.get('add') !== '1') return;
    setDrawer({ open: true, product: null, preset: { category_id: params.get('cat') || '', subcategory_id: params.get('sub') || '' } });
    const next = new URLSearchParams(params);
    ['add', 'cat', 'sub'].forEach((key) => next.delete(key));
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const replaceProduct = (updated) => setProducts((list) => list.map((p) => (p.id === updated.id ? updated : p)));

  function setParam(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  /** Save a few fields at once (toggles, quick price, stock). With `optimistic` the row updates first and rolls back on failure. */
  async function patch(product, changes, optimistic) {
    if (optimistic) replaceProduct({ ...product, ...optimistic });
    try {
      const { data: saved } = await api.patch(`/admin/products/${product.id}`, changes);
      replaceProduct(saved.product);
      return true;
    } catch (err) {
      if (optimistic) replaceProduct(product);
      toast.error(err.message);
      return false;
    }
  }

  async function confirmDelete() {
    setDeleteBusy(true);
    try {
      await api.delete(`/admin/products/${deleting.id}`, { params: { hard: 'true' } });
      toast.success(`${deleting.name} deleted.`);
      setDeleting(null);
      retry();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  const openNew = () => setDrawer({ open: true, product: null, preset: null });
  const total = data?.pagination.total ?? 0;
  const totalPages = data?.pagination.total_pages ?? 1;
  const filtered = Boolean(q || category || show);

  return (
    <>
      <PageHeader title="Plants" description={data ? `${plural(total, 'plant')} in this view` : 'Everything in the catalogue'}>
        <button type="button" className="btn btn-sm btn-primary" onClick={openNew}>
          <Plus size={16} aria-hidden="true" />
          Add new plant
        </button>
      </PageHeader>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative col-span-2 sm:col-span-1">
          <label htmlFor="plant-search" className="visually-hidden">
            Search plants
          </label>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="plant-search"
            type="search"
            className="field field-sm pl-9"
            placeholder="Search by name or botanical name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="plant-category" className="visually-hidden">
            Filter by category
          </label>
          <select id="plant-category" className="field field-sm" value={category} onChange={(event) => setParam('category', event.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <optgroup key={c.id} label={c.name}>
                <option value={c.slug}>All {c.name.toLowerCase()}</option>
                {c.subcategories.map((s) => (
                  <option key={s.id} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="plant-show" className="visually-hidden">
            Filter by status
          </label>
          <select id="plant-show" className="field field-sm" value={show} onChange={(event) => setParam('show', event.target.value)}>
            {SHOW.map((s) => (
              <option key={s.value || 'all'} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-2.5 text-sm text-muted">
        <strong className="font-semibold text-ink-2">Active</strong> shows a plant in the shop.{' '}
        <strong className="font-semibold text-ink-2">Featured</strong> adds it to the favourites on the home page.
      </p>

      <section className="card mt-3 overflow-hidden" aria-label="Plants">
        {error ? (
          <ErrorRow message={error.message} onRetry={retry} />
        ) : !products ? (
          <TableSkeleton rows={8} />
        ) : products.length === 0 ? (
          <EmptyRow
            title={filtered ? 'No plants match these filters' : 'No plants yet'}
            action={
              !filtered && (
                <button type="button" className="btn btn-sm btn-primary" onClick={openNew}>
                  Add your first plant
                </button>
              )
            }
          >
            {filtered ? 'Clear the search or choose another category.' : 'Plants you add appear in the shop straight away.'}
          </EmptyRow>
        ) : (
          <>
            <div className={`hidden items-center border-b border-rule px-4 py-2.5 text-[0.8125rem] font-semibold text-muted @4xl:grid ${COLS}`} aria-hidden="true">
              <span>Plant</span>
              <span>MRP and offer price</span>
              <span>Stock</span>
              <span>Active</span>
              <span>Featured</span>
              <span className="text-right">Actions</span>
            </div>
            <ul className={`divide-y divide-rule ${loading ? 'opacity-60' : ''} transition-opacity duration-150`}>
              {products.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  onPatch={patch}
                  onEdit={() => setDrawer({ open: true, product, preset: null })}
                  onDelete={() => setDeleting(product)}
                />
              ))}
            </ul>
          </>
        )}
      </section>

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-end gap-3" aria-label="Pages">
          <button type="button" className="btn btn-sm btn-quiet" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>
            Previous
          </button>
          <p className="tabular text-sm text-ink-2">
            Page {page} of {totalPages}
          </p>
          <button type="button" className="btn btn-sm btn-quiet" disabled={page >= totalPages} onClick={() => setParam('page', String(page + 1))}>
            Next
          </button>
        </nav>
      )}

      <ProductDrawer
        open={drawer.open}
        product={drawer.product}
        preset={drawer.preset}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        onSaved={() => {
          setDrawer((d) => ({ ...d, open: false }));
          retry();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        confirmLabel="Delete plant"
      >
        <p>It is removed from the shop and from every cart and wishlist. Past orders keep its name and price.</p>
        <p>This cannot be undone. To keep the listing, mark it out of stock or switch Active off instead.</p>
      </ConfirmDialog>
    </>
  );
}

/** One plant: a single line on a wide page, two short lines on a narrow one. */
function ProductRow({ product, onPatch, onEdit, onDelete }) {
  const [editingStock, setEditingStock] = useState(false);
  const out = product.stock_qty === 0;
  const shelf = [product.category?.name, product.subcategory?.name].filter(Boolean).join(' / ');

  return (
    <li
      data-plant={product.name}
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-1.5 ${COLS} ${product.is_active ? '' : 'bg-paper'}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 rounded-lg"
          aria-label={`Change the photo or details of ${product.name}`}
          title="Change photo or details"
        >
          <PlantImage src={product.image_url} alt="" widths={[96]} sizes="40px" className="size-10 rounded-lg" />
        </button>
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink" title={product.botanical_name || undefined}>
            {product.name}
          </p>
          <p className="truncate text-sm text-muted">{shelf || 'No category'}</p>
        </div>
      </div>

      {/* In the page source the actions sit beside the name, so on a narrow page they share its line. */}
      <div className="flex items-center justify-end gap-0.5 @4xl:order-last">
        {out ? (
          <button
            type="button"
            className="icon-btn size-9 text-leaf"
            onClick={() => setEditingStock(true)}
            aria-label={`Restock ${product.name}`}
            title="Restock"
          >
            <PackagePlus size={17} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn size-9 hover:bg-warn-soft hover:text-warn"
            onClick={() => onPatch(product, { stock_qty: 0 }, { stock_qty: 0, in_stock: false })}
            aria-label={`Mark ${product.name} out of stock`}
            title="Mark out of stock"
          >
            <PackageX size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="icon-btn size-9" onClick={onEdit} aria-label={`Edit ${product.name}`} title="Edit">
          <Pencil size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn size-9 hover:bg-error-soft hover:text-error"
          onClick={onDelete}
          aria-label={`Delete ${product.name}`}
          title="Delete"
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>

      <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 @4xl:contents">
        <div className="min-w-0">
          <QuickPrice product={product} onPatch={onPatch} />
        </div>
        <div className="min-w-0">
          <QuickStock product={product} onPatch={onPatch} editing={editingStock} setEditing={setEditingStock} />
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={product.is_active}
            label={`${product.name} is active in the shop`}
            onChange={(value) => onPatch(product, { is_active: value }, { is_active: value })}
          />
          <Label>Active</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={product.is_featured}
            tone="pink"
            label={`${product.name} is featured`}
            onChange={(value) => onPatch(product, { is_featured: value }, { is_featured: value })}
          />
          <Label>Featured</Label>
        </div>
      </div>
    </li>
  );
}

/**
 * The stock count. Click it to type a new number (Enter saves, Escape cancels).
 * "Out of stock" keeps the listing in the shop but stops it being ordered.
 */
function QuickStock({ product, onPatch, editing, setEditing }) {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);
  const stock = product.stock_qty;

  useEffect(() => {
    if (!editing) return;
    setValue(stock === 0 ? '' : String(stock));
    // Wait for the input to exist before focusing it.
    const frame = requestAnimationFrame(() => inputRef.current?.select());
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const number = Number(value);
  const valid = value !== '' && Number.isInteger(number) && number >= 0 && number <= 1000000;

  async function save(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    const ok = await onPatch(product, { stock_qty: number });
    setSaving(false);
    if (ok) setEditing(false);
  }

  if (!editing) {
    const tone = stock === 0 ? 'text-error' : stock <= 5 ? 'text-warn' : 'text-ink';
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="group -mx-2 flex min-h-10 items-center gap-2 rounded-field px-2 text-left transition-colors duration-150 hover:bg-mint"
        aria-label={`Edit stock of ${product.name}, now ${stock === 0 ? 'out of stock' : stock}`}
      >
        <span className={`tabular font-semibold ${tone}`}>{stock === 0 ? 'Out of stock' : stock}</span>
        {stock > 0 && <span className="text-sm text-muted @4xl:hidden">in stock</span>}
        {stock > 0 && stock <= 5 && <span className="text-sm text-warn">low</span>}
        <Pencil size={14} className="text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setEditing(false);
        }
      }}
      className="flex items-center gap-1"
    >
      <label className="visually-hidden" htmlFor={`stock-${product.id}`}>
        Stock of {product.name}
      </label>
      <input
        ref={inputRef}
        id={`stock-${product.id}`}
        className="field field-sm tabular w-16 px-2"
        type="number"
        inputMode="numeric"
        min="0"
        step="1"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={valid || value === '' ? undefined : 'true'}
      />
      <button type="submit" className="icon-btn size-9 bg-leaf text-leaf-ink hover:bg-leaf-deep hover:text-leaf-ink" disabled={!valid || saving} aria-label="Save stock">
        {saving ? <Spinner size={16} /> : <Check size={16} aria-hidden="true" />}
      </button>
      <button type="button" className="icon-btn size-9" onClick={() => setEditing(false)} disabled={saving} aria-label="Cancel stock edit">
        <X size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

/**
 * MRP, offer price and the discount they produce. Click the prices to edit both
 * in place: Enter saves, Escape cancels, and the percentage updates as you type.
 */
function QuickPrice({ product, onPatch }) {
  const [editing, setEditing] = useState(false);
  const [mrp, setMrp] = useState('');
  const [offer, setOffer] = useState('');
  const [saving, setSaving] = useState(false);
  const offerRef = useRef(null);

  function start() {
    setMrp(String(product.retail_price));
    setOffer(String(product.selling_price));
    setEditing(true);
  }

  useEffect(() => {
    if (editing) offerRef.current?.select();
  }, [editing]);

  const mrpValue = Number(mrp);
  const offerValue = Number(offer);
  const valid = mrp !== '' && offer !== '' && mrpValue > 0 && offerValue >= 0 && offerValue <= mrpValue;
  const livePercent = valid && offerValue < mrpValue ? Math.round(((mrpValue - offerValue) / mrpValue) * 100) : 0;

  async function save(event) {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    const ok = await onPatch(product, { retail_price: mrpValue, selling_price: offerValue });
    setSaving(false);
    if (ok) setEditing(false);
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={start}
        className="group -mx-2 flex min-h-10 items-center gap-2 rounded-field px-2 text-left transition-colors duration-150 hover:bg-mint"
        aria-label={`Edit prices of ${product.name}. MRP ${rupees(product.retail_price)}, offer price ${rupees(product.selling_price)}`}
      >
        <span className="mrp text-sm">{rupees(product.retail_price)}</span>
        <span className="price">{rupees(product.selling_price)}</span>
        {product.discount_percent > 0 && <span className="pill-off">{product.discount_percent}% off</span>}
        <Pencil size={14} className="text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      onSubmit={save}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          setEditing(false);
        }
      }}
      className="flex flex-wrap items-center gap-1.5"
    >
      <label className="visually-hidden" htmlFor={`mrp-${product.id}`}>
        Retail MRP in rupees
      </label>
      <input
        id={`mrp-${product.id}`}
        className="field field-sm tabular w-20 px-2"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={mrp}
        onChange={(event) => setMrp(event.target.value)}
        title="Retail MRP"
      />
      <label className="visually-hidden" htmlFor={`offer-${product.id}`}>
        Offer price in rupees
      </label>
      <input
        ref={offerRef}
        id={`offer-${product.id}`}
        className="field field-sm tabular w-20 px-2"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={offer}
        onChange={(event) => setOffer(event.target.value)}
        aria-invalid={valid ? undefined : 'true'}
        title="Offer price"
      />
      <span className={`tabular w-10 text-sm font-semibold ${valid ? 'text-accent-deep' : 'text-error'}`} aria-live="polite">
        {valid ? `${livePercent}%` : 'Fix'}
      </span>
      <button type="submit" className="icon-btn size-9 bg-leaf text-leaf-ink hover:bg-leaf-deep hover:text-leaf-ink" disabled={!valid || saving} aria-label="Save prices">
        {saving ? <Spinner size={16} /> : <Check size={16} aria-hidden="true" />}
      </button>
      <button type="button" className="icon-btn size-9" onClick={() => setEditing(false)} disabled={saving} aria-label="Cancel price edit">
        <X size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

/** Names a switch on a narrow page, where there is no header row to do it. */
function Label({ children }) {
  return (
    <span className="text-sm text-ink-2 @4xl:hidden" aria-hidden="true">
      {children}
    </span>
  );
}

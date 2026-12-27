import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import api from '../../lib/api';
import { rupees } from '../../lib/format';
import { sized } from '../../lib/image';
import { useCatalog } from '../../context/CatalogContext';
import { useToast } from '../../context/ToastContext';
import { Drawer, Spinner, Switch } from './ui';

const MAX_UPLOAD = 5 * 1024 * 1024;
const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'];
const DIFFICULTIES = ['Easy', 'Moderate', 'Expert'];

const BLANK = {
  name: '',
  botanical_name: '',
  category_id: '',
  subcategory_id: '',
  retail_price: '',
  selling_price: '',
  stock_qty: '0',
  care_sunlight: '',
  care_water: '',
  care_difficulty: 'Easy',
  description: '',
  image_url: '',
  is_featured: false,
  is_active: true,
};

function toForm(product) {
  if (!product) return BLANK;
  return {
    name: product.name || '',
    botanical_name: product.botanical_name || '',
    category_id: product.category ? String(product.category.id) : '',
    subcategory_id: product.subcategory ? String(product.subcategory.id) : '',
    retail_price: String(product.retail_price ?? ''),
    selling_price: String(product.selling_price ?? ''),
    stock_qty: String(product.stock_qty ?? 0),
    care_sunlight: product.care?.sunlight || '',
    care_water: product.care?.water || '',
    care_difficulty: product.care?.difficulty || 'Easy',
    description: product.description || '',
    image_url: product.image_url || '',
    is_featured: Boolean(product.is_featured),
    is_active: Boolean(product.is_active),
  };
}

function validate(form) {
  const errors = {};
  const mrp = Number(form.retail_price);
  const price = Number(form.selling_price);
  const stock = Number(form.stock_qty);
  if (!form.name.trim()) errors.name = 'Give the plant a name.';
  if (!form.category_id) errors.category_id = 'Choose a category.';
  if (form.retail_price === '' || !(mrp > 0)) errors.retail_price = 'Enter the retail MRP in rupees.';
  if (form.selling_price === '' || !(price >= 0)) errors.selling_price = 'Enter your selling price in rupees.';
  else if (mrp > 0 && price > mrp) errors.selling_price = 'The selling price cannot be higher than the MRP.';
  if (form.stock_qty === '' || !Number.isInteger(stock) || stock < 0) errors.stock_qty = 'Enter a whole number, 0 or more.';
  if (form.image_url && !/^https?:\/\/\S+$/i.test(form.image_url.trim())) errors.image_url = 'Enter a full link starting with https://';
  return errors;
}

/** Add or edit a plant. `product` is null when adding. */
export default function ProductDrawer({ open, product, preset, onClose, onSaved }) {
  const { categories } = useCatalog();
  const toast = useToast();
  const fileRef = useRef(null);

  const [form, setForm] = useState(BLANK);
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!open) return;
    // A new plant started from the Categories page arrives with its category chosen.
    setForm(product ? toForm(product) : { ...BLANK, category_id: preset?.category_id || '', subcategory_id: preset?.subcategory_id || '' });
    setTouched({});
    setSaving(false);
    setUploading(false);
    setUploadError('');
    setSaveError('');
  }, [open, product, preset]);

  const errors = validate(form);
  const errorFor = (key) => (touched[key] ? errors[key] : '');
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const bind = (key) => ({
    id: `pd-${key}`,
    name: key,
    value: form[key],
    onChange: (event) => set(key, event.target.value),
    onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
    'aria-invalid': errorFor(key) ? 'true' : undefined,
    'aria-describedby': `pd-${key}-help`,
  });

  const category = categories.find((c) => String(c.id) === form.category_id);
  const subcategories = category?.subcategories || [];

  // Live preview of what the customer saves.
  const mrp = Number(form.retail_price);
  const price = Number(form.selling_price);
  const hasPrices = form.retail_price !== '' && form.selling_price !== '' && mrp > 0 && price >= 0;
  const savings = hasPrices ? Math.round((mrp - price) * 100) / 100 : 0;
  const percent = hasPrices && price < mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!UPLOAD_TYPES.includes(file.type)) {
      setUploadError('Choose a JPEG, PNG, WebP, AVIF or HEIC photo.');
      return;
    }
    if (file.size > MAX_UPLOAD) {
      setUploadError('That photo is larger than 5 MB. Choose a smaller one.');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const body = new FormData();
      body.append('image', file);
      const { data } = await api.post('/admin/upload', body, { timeout: 60000 });
      set('image_url', data.url);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setTouched(Object.fromEntries(Object.keys(BLANK).map((key) => [key, true])));
    const firstBad = Object.keys(errors)[0];
    if (firstBad) {
      document.getElementById(`pd-${firstBad}`)?.focus();
      return;
    }

    const payload = {
      name: form.name.trim(),
      botanical_name: form.botanical_name.trim(),
      category_id: Number(form.category_id),
      subcategory_id: form.subcategory_id ? Number(form.subcategory_id) : null,
      retail_price: Number(form.retail_price),
      selling_price: Number(form.selling_price),
      stock_qty: Number(form.stock_qty),
      care_sunlight: form.care_sunlight.trim(),
      care_water: form.care_water.trim(),
      care_difficulty: form.care_difficulty,
      description: form.description.trim(),
      image_url: form.image_url.trim(),
      is_featured: form.is_featured,
      is_active: form.is_active,
    };

    setSaving(true);
    setSaveError('');
    try {
      const { data } = product
        ? await api.patch(`/admin/products/${product.id}`, payload)
        : await api.post('/admin/products', payload);
      toast.success(product ? `${data.product.name} updated.` : `${data.product.name} added to the shop.`);
      onSaved(data.product);
    } catch (err) {
      setSaveError(err.message);
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={product ? `Edit ${product.name}` : 'Add new plant'}
      footer={
        <>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="plant-form" className="btn btn-sm btn-primary" disabled={saving || uploading} aria-busy={saving}>
            {saving && <Spinner size={16} />}
            {product ? 'Save changes' : 'Add plant'}
          </button>
        </>
      }
    >
      <form id="plant-form" onSubmit={onSubmit} noValidate className="space-y-6">
        {/* ---- Photo ---- */}
        <fieldset>
          <legend className="label">Photo</legend>
          <div className="flex gap-4">
            <div className="relative aspect-4/5 w-28 shrink-0 overflow-hidden rounded-inner border border-rule bg-paper-2">
              {form.image_url && !errors.image_url ? (
                <img src={sized(form.image_url.trim(), 320)} alt="Photo preview" width="112" height="140" className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-muted">
                  <ImagePlus size={24} aria-hidden="true" />
                </span>
              )}
              {uploading && (
                <span className="absolute inset-0 grid place-items-center bg-surface/80 text-leaf" role="status" aria-label="Uploading photo">
                  <Spinner size={22} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <input ref={fileRef} type="file" accept={UPLOAD_TYPES.join(',')} className="visually-hidden" onChange={onFile} tabIndex={-1} aria-hidden="true" />
              <button type="button" className="btn btn-sm btn-soft" onClick={() => fileRef.current?.click()} disabled={uploading}>
                <ImagePlus size={16} aria-hidden="true" />
                {form.image_url ? 'Replace photo' : 'Upload photo'}
              </button>
              <p className="help" data-tone={uploadError ? 'error' : undefined} role={uploadError ? 'alert' : undefined}>
                {uploadError || 'JPEG, PNG, WebP, AVIF or HEIC, up to 5 MB.'}
              </p>
              <label className="label mt-3" htmlFor="pd-image_url">
                Or paste an image link
              </label>
              <input className="field field-sm" type="url" inputMode="url" placeholder="https://" {...bind('image_url')} />
              <p id="pd-image_url-help" className="help" data-tone="error">
                {errorFor('image_url')}
              </p>
            </div>
          </div>
        </fieldset>

        {/* ---- Name ---- */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pd-name">
              Name
            </label>
            <input className="field field-sm" type="text" maxLength={160} required {...bind('name')} />
            <p id="pd-name-help" className="help" data-tone="error">
              {errorFor('name')}
            </p>
          </div>
          <div>
            <label className="label" htmlFor="pd-botanical_name">
              Botanical name
            </label>
            <input className="field field-sm italic" type="text" maxLength={160} {...bind('botanical_name')} />
            <p id="pd-botanical_name-help" className="help" />
          </div>
          <div>
            <label className="label" htmlFor="pd-category_id">
              Category
            </label>
            <select
              className="field field-sm"
              required
              {...bind('category_id')}
              onChange={(event) => setForm((f) => ({ ...f, category_id: event.target.value, subcategory_id: '' }))}
            >
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <p id="pd-category_id-help" className="help" data-tone="error">
              {errorFor('category_id')}
            </p>
          </div>
          <div>
            <label className="label" htmlFor="pd-subcategory_id">
              Subcategory
            </label>
            <select className="field field-sm" disabled={!category} {...bind('subcategory_id')}>
              <option value="">{category ? 'None' : 'Choose a category first'}</option>
              {subcategories.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <p id="pd-subcategory_id-help" className="help" />
          </div>
        </div>

        {/* ---- Price and stock ---- */}
        <div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="pd-retail_price">
                Retail MRP (₹)
              </label>
              <input className="field field-sm tabular" type="number" inputMode="decimal" min="0" step="0.01" required {...bind('retail_price')} />
              <p id="pd-retail_price-help" className="help" data-tone="error">
                {errorFor('retail_price')}
              </p>
            </div>
            <div>
              <label className="label" htmlFor="pd-selling_price">
                Selling price (₹)
              </label>
              <input className="field field-sm tabular" type="number" inputMode="decimal" min="0" step="0.01" required {...bind('selling_price')} />
              <p id="pd-selling_price-help" className="help" data-tone="error">
                {errorFor('selling_price')}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="label" htmlFor="pd-stock_qty">
                Stock quantity
              </label>
              <input className="field field-sm tabular" type="number" inputMode="numeric" min="0" step="1" required {...bind('stock_qty')} />
              <p id="pd-stock_qty-help" className="help" data-tone={errorFor('stock_qty') ? 'error' : undefined}>
                {errorFor('stock_qty') ||
                  (Number(form.stock_qty) > 0 ? (
                    <button type="button" className="link-quiet" onClick={() => set('stock_qty', '0')}>
                      Mark out of stock
                    </button>
                  ) : (
                    'Out of stock: still listed, cannot be ordered.'
                  ))}
              </p>
            </div>
          </div>
          <p className="tabular rounded-field bg-paper-2 px-3 py-2 text-sm" aria-live="polite">
            {!hasPrices ? (
              <span className="text-muted">Enter both prices to see what customers save.</span>
            ) : savings > 0 ? (
              <>
                <span className="text-ink-2">Customers save </span>
                <span className="font-semibold text-accent-deep">
                  {rupees(savings)} ({percent}% off)
                </span>
                <span className="text-ink-2"> and pay </span>
                <span className="font-semibold text-leaf">{rupees(price)}</span>
              </>
            ) : savings === 0 ? (
              <span className="text-muted">Same as the MRP, so no saving is shown in the shop.</span>
            ) : (
              <span className="font-semibold text-error">The selling price is above the MRP.</span>
            )}
          </p>
        </div>

        {/* ---- Care ---- */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pd-care_sunlight">
              Sunlight
            </label>
            <input className="field field-sm" type="text" maxLength={120} placeholder="Bright indirect light" {...bind('care_sunlight')} />
            <p id="pd-care_sunlight-help" className="help" />
          </div>
          <div>
            <label className="label" htmlFor="pd-care_water">
              Water
            </label>
            <input className="field field-sm" type="text" maxLength={120} placeholder="When the topsoil is dry" {...bind('care_water')} />
            <p id="pd-care_water-help" className="help" />
          </div>
          <div>
            <label className="label" htmlFor="pd-care_difficulty">
              Difficulty
            </label>
            <select className="field field-sm" {...bind('care_difficulty')}>
              {DIFFICULTIES.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
            <p id="pd-care_difficulty-help" className="help" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="pd-description">
            Description
          </label>
          <textarea className="field field-sm" rows={4} maxLength={10000} {...bind('description')} />
          <p id="pd-description-help" className="help" />
        </div>

        {/* ---- Visibility ---- */}
        <div className="divide-y divide-rule rounded-field border border-rule">
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="font-semibold text-ink">Featured</p>
              <p className="text-sm text-muted">Shown among the favourites on the home page.</p>
            </div>
            <Switch checked={form.is_featured} onChange={(value) => set('is_featured', value)} label="Featured" tone="pink" />
          </div>
          <div className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="font-semibold text-ink">Active</p>
              <p className="text-sm text-muted">Visible in the shop. Switch off to hide it without deleting.</p>
            </div>
            <Switch checked={form.is_active} onChange={(value) => set('is_active', value)} label="Active" />
          </div>
        </div>

        <p className="help" data-tone="error" role="alert">
          {saveError}
        </p>
      </form>
    </Drawer>
  );
}

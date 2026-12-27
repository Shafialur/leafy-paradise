import { useEffect, useState } from 'react';
import { Gift, Pencil, Plus, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../hooks/useApi';
import useTitle from '../../hooks/useTitle';
import { useOffers } from '../../context/OffersContext';
import { useToast } from '../../context/ToastContext';
import { plural } from '../../lib/format';
import { ConfirmDialog, Drawer, EmptyRow, ErrorRow, PageHeader, Spinner, Switch, TableSkeleton } from './ui';

const BLANK = { title: '', description: '', min_plants: '3', gift_label: '', is_active: true };

export default function Offers() {
  useTitle('Offers, admin');
  const toast = useToast();
  const { reload: reloadShop } = useOffers();
  const { data, error, retry } = useApi('/admin/offers');

  const [offers, setOffers] = useState(null);
  useEffect(() => {
    if (data) setOffers(data.offers);
  }, [data]);

  const [drawer, setDrawer] = useState({ open: false, offer: null });
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  /** Reload this list and what customers see in the shop. */
  function refresh() {
    retry();
    reloadShop();
  }

  /** The switch flips at once and goes back if the save fails. */
  async function setActive(offer, on) {
    setOffers((list) => list.map((o) => (o.id === offer.id ? { ...o, is_active: on } : o)));
    try {
      await api.patch(`/admin/offers/${offer.id}`, { is_active: on });
      reloadShop();
    } catch (err) {
      setOffers((list) => list.map((o) => (o.id === offer.id ? offer : o)));
      toast.error(err.message);
    }
  }

  async function confirmDelete() {
    setDeleteBusy(true);
    try {
      await api.delete(`/admin/offers/${deleting.id}`);
      toast.success(`"${deleting.title}" removed.`);
      setDeleting(null);
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Offers" description="What customers earn when they order enough plants together.">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setDrawer({ open: true, offer: null })}>
          <Plus size={16} aria-hidden="true" />
          New offer
        </button>
      </PageHeader>

      <section className="card mt-6 overflow-hidden" aria-label="Offers">
        {error ? (
          <ErrorRow message={error.message} onRetry={retry} />
        ) : !offers ? (
          <TableSkeleton rows={3} />
        ) : offers.length === 0 ? (
          <EmptyRow
            title="No offers yet"
            action={
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setDrawer({ open: true, offer: null })}>
                Create the first offer
              </button>
            }
          >
            An offer appears on the home page, in the top bar and in every cart as soon as it is switched on.
          </EmptyRow>
        ) : (
          <ul className="divide-y divide-rule">
            {offers.map((offer) => (
              <li key={offer.id} className={`flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 ${offer.is_active ? '' : 'bg-paper'}`}>
                <Gift size={22} className={`shrink-0 ${offer.is_active ? 'text-accent' : 'text-muted'}`} aria-hidden="true" />
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold text-ink">{offer.title}</p>
                  {offer.description && <p className="mt-0.5 text-sm text-muted">{offer.description}</p>}
                  <p className="tabular mt-1.5 text-sm text-ink-2">
                    Starts at {plural(offer.min_plants, 'plant')}. Customer receives: {offer.gift_label}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-20 text-right text-sm text-muted">{offer.is_active ? 'Showing' : 'Switched off'}</span>
                  <Switch
                    checked={offer.is_active}
                    tone="pink"
                    label={`Show "${offer.title}" to customers`}
                    onChange={(on) => setActive(offer, on)}
                  />
                  <button
                    type="button"
                    className="icon-btn ml-2 size-10"
                    onClick={() => setDrawer({ open: true, offer })}
                    aria-label={`Edit ${offer.title}`}
                  >
                    <Pencil size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn size-10 hover:bg-error-soft hover:text-error"
                    onClick={() => setDeleting(offer)}
                    aria-label={`Remove ${offer.title}`}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <OfferDrawer
        open={drawer.open}
        offer={drawer.offer}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        onSaved={() => {
          setDrawer((d) => ({ ...d, open: false }));
          refresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={deleting ? `Remove "${deleting.title}"?` : ''}
        confirmLabel="Remove offer"
      >
        <p>Customers stop seeing it straight away. Orders that already earned it keep their free gift.</p>
        <p>To pause it for a while, switch it off instead.</p>
      </ConfirmDialog>
    </>
  );
}

function OfferDrawer({ open, offer, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(BLANK);
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(
      offer
        ? {
            title: offer.title,
            description: offer.description || '',
            min_plants: String(offer.min_plants),
            gift_label: offer.gift_label,
            is_active: offer.is_active,
          }
        : BLANK
    );
    setTouched({});
    setSaving(false);
    setSaveError('');
  }, [open, offer]);

  const plants = Number(form.min_plants);
  const errors = {};
  if (!form.title.trim()) errors.title = 'Give the offer a short headline.';
  if (!Number.isInteger(plants) || plants < 1 || plants > 100) errors.min_plants = 'Enter a whole number from 1 to 100.';
  if (!form.gift_label.trim()) errors.gift_label = 'Say what the customer receives.';
  const errorFor = (key) => (touched[key] ? errors[key] : '');

  const bind = (key) => ({
    id: `of-${key}`,
    name: key,
    value: form[key],
    onChange: (event) => setForm((f) => ({ ...f, [key]: event.target.value })),
    onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
    'aria-invalid': errorFor(key) ? 'true' : undefined,
    'aria-describedby': `of-${key}-help`,
  });

  async function onSubmit(event) {
    event.preventDefault();
    setTouched({ title: true, min_plants: true, gift_label: true });
    const firstBad = Object.keys(errors)[0];
    if (firstBad) {
      document.getElementById(`of-${firstBad}`)?.focus();
      return;
    }
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      min_plants: plants,
      gift_label: form.gift_label.trim(),
      is_active: form.is_active,
    };
    setSaving(true);
    setSaveError('');
    try {
      if (offer) await api.patch(`/admin/offers/${offer.id}`, payload);
      else await api.post('/admin/offers', payload);
      toast.success(offer ? 'Offer updated.' : 'Offer added.');
      onSaved();
    } catch (err) {
      setSaveError(err.message);
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={offer ? 'Edit offer' : 'New offer'}
      footer={
        <>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="offer-form" className="btn btn-sm btn-primary" disabled={saving} aria-busy={saving}>
            {saving && <Spinner size={16} />}
            {offer ? 'Save changes' : 'Add offer'}
          </button>
        </>
      }
    >
      <form id="offer-form" onSubmit={onSubmit} noValidate className="space-y-1">
        <div>
          <label className="label" htmlFor="of-title">
            Headline
          </label>
          <input className="field field-sm" type="text" maxLength={120} placeholder="Buy 3 plants, get 1 free" required {...bind('title')} />
          <p id="of-title-help" className="help" data-tone={errorFor('title') ? 'error' : undefined}>
            {errorFor('title') || 'Shown in the top bar and on the home page.'}
          </p>
        </div>

        <div>
          <label className="label" htmlFor="of-description">
            Description <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea className="field field-sm" rows={3} maxLength={300} {...bind('description')} />
          <p id="of-description-help" className="help">
            One or two sentences under the headline.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <div>
            <label className="label" htmlFor="of-min_plants">
              Plants needed
            </label>
            <input className="field field-sm tabular" type="number" inputMode="numeric" min="1" max="100" step="1" required {...bind('min_plants')} />
            <p id="of-min_plants-help" className="help" data-tone="error">
              {errorFor('min_plants')}
            </p>
          </div>
          <div>
            <label className="label" htmlFor="of-gift_label">
              What the customer receives
            </label>
            <input className="field field-sm" type="text" maxLength={120} placeholder="1 surprise plant, free" required {...bind('gift_label')} />
            <p id="of-gift_label-help" className="help" data-tone="error">
              {errorFor('gift_label')}
            </p>
          </div>
        </div>

        {/* What a shopper reads in the cart, so the wording can be checked before saving. */}
        <p className="rounded-field bg-blossom p-3 text-sm text-ink" aria-live="polite">
          {Object.keys(errors).length === 0 ? (
            <>
              In the cart: “Add {Math.max(plants - 1, 1)} more {plants - 1 === 1 || plants === 1 ? 'plant' : 'plants'} to get{' '}
              {form.gift_label.trim()}”, then “With this order: {form.gift_label.trim()}”.
            </>
          ) : (
            <span className="text-muted">Fill in the headline, the number of plants and the gift to preview the cart message.</span>
          )}
        </p>

        <div className="flex items-center justify-between gap-4 rounded-field border border-rule px-4 py-3">
          <div>
            <p className="font-semibold text-ink">Show to customers</p>
            <p className="text-sm text-muted">Switch off to pause the offer without removing it.</p>
          </div>
          <Switch checked={form.is_active} tone="pink" label="Show to customers" onChange={(on) => setForm((f) => ({ ...f, is_active: on }))} />
        </div>

        <p className="help" data-tone="error" role="alert">
          {saveError}
        </p>
      </form>
    </Drawer>
  );
}

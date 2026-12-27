import { useEffect, useState } from 'react';
import { Gift, Trash2 } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../hooks/useApi';
import { useOffers } from '../../context/OffersContext';
import { useToast } from '../../context/ToastContext';
import PlantImage from '../../components/PlantImage';
import QtyStepper from '../../components/QtyStepper';
import { plural, rupees } from '../../lib/format';
import { Drawer, Spinner } from './ui';

const MAX_PER_LINE = 500;

function toLines(order) {
  return order.items.map((item) => ({
    key: `line-${item.id}`,
    id: item.id,
    product_id: item.product_id,
    name: item.product_name,
    image_url: item.image_url,
    quantity: item.quantity,
    unit_price: String(item.unit_price),
  }));
}

/**
 * Edit an order after the WhatsApp conversation: the plants and how many, the
 * price of each, who it is for and where it goes, and the free gift. Saving
 * moves stock to match and recalculates the totals on the server.
 */
export default function OrderEditor({ open, order, onClose, onSaved }) {
  const toast = useToast();
  const { offers } = useOffers();
  const catalogue = useApi(open ? '/admin/products' : null, { limit: 100, active: 'true' });
  const plants = catalogue.data?.products || [];

  const [form, setForm] = useState(null);
  const [lines, setLines] = useState([]);
  const [saving, setSaving] = useState(''); // '' | 'save' | 'confirm'
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!open || !order) return;
    setForm({
      customer_name: order.customer_name,
      phone: order.phone,
      address: order.address,
      city: order.city,
      pincode: order.pincode,
      notes: order.notes || '',
      gift_note: order.gift_note || '',
      tracking_id: order.tracking_id || '',
    });
    setLines(toLines(order));
    setSaving('');
    setSaveError('');
  }, [open, order]);

  if (!order || !form) return <Drawer open={false} onClose={onClose} title="" />;

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const setLine = (key, changes) => setLines((list) => list.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  function addPlant(productId) {
    const plant = plants.find((p) => String(p.id) === productId);
    if (!plant) return;
    setLines((list) => {
      const same = list.find((l) => l.product_id === plant.id);
      if (same) return list.map((l) => (l === same ? { ...l, quantity: Math.min(MAX_PER_LINE, l.quantity + 1) } : l));
      return [
        ...list,
        { key: `new-${plant.id}`, product_id: plant.id, name: plant.name, image_url: plant.image_url, quantity: 1, unit_price: String(plant.selling_price) },
      ];
    });
  }

  const plantCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + l.quantity * (Number(l.unit_price) || 0), 0);
  const badPrice = lines.some((l) => l.unit_price === '' || !(Number(l.unit_price) >= 0));
  const canSave = lines.length > 0 && !badPrice && !saving;

  // Which running offer this order reaches now, to help keep the gift line right.
  const earned = offers.filter((o) => plantCount >= o.min_plants);
  const suggestion = earned.length ? earned.map((o) => `${o.gift_label} (${o.title})`).join('; ') : '';

  async function save(markConfirmed) {
    if (!canSave) return;
    setSaving(markConfirmed ? 'confirm' : 'save');
    setSaveError('');
    try {
      const { data } = await api.patch(`/admin/orders/${order.id}`, {
        customer_name: form.customer_name,
        phone: form.phone,
        address: form.address,
        city: form.city,
        pincode: form.pincode,
        notes: form.notes,
        gift_note: form.gift_note,
        tracking_id: form.tracking_id,
        items: lines.map((l) => ({
          ...(l.id ? { id: l.id } : { product_id: l.product_id }),
          quantity: l.quantity,
          unit_price: Number(l.unit_price),
        })),
        ...(markConfirmed ? { status: 'Confirmed' } : {}),
      });
      toast.success(markConfirmed ? `${order.order_code} saved and confirmed.` : `${order.order_code} saved.`);
      onSaved(data.order);
    } catch (err) {
      setSaveError(err.message);
      setSaving('');
    }
  }

  const canConfirm = order.status === 'Pending';

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Edit order ${order.order_code}`}
      footer={
        <>
          <button type="button" className="btn btn-sm btn-quiet" onClick={onClose} disabled={Boolean(saving)}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn-sm ${canConfirm ? 'btn-quiet' : 'btn-primary'}`}
            onClick={() => save(false)}
            disabled={!canSave}
            aria-busy={saving === 'save'}
          >
            {saving === 'save' && <Spinner size={16} />}
            Save changes
          </button>
          {canConfirm && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => save(true)} disabled={!canSave} aria-busy={saving === 'confirm'}>
              {saving === 'confirm' && <Spinner size={16} />}
              Save and confirm
            </button>
          )}
        </>
      }
    >
      <div className="space-y-7">
        {/* ---- Plants ---- */}
        <section aria-labelledby="oe-plants">
          <h3 id="oe-plants" className="font-sans text-[0.9375rem] font-semibold text-ink">
            Plants in this order
          </h3>
          <ul className="mt-3 divide-y divide-rule rounded-field border border-rule">
            {lines.map((line) => (
              <li key={line.key} className="flex gap-3 p-3">
                <PlantImage src={line.image_url} alt="" widths={[120]} sizes="48px" className="size-12 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 truncate font-semibold text-ink">{line.name}</p>
                    <p className="tabular shrink-0 font-semibold text-ink">{rupees(line.quantity * (Number(line.unit_price) || 0))}</p>
                  </div>
                  {!line.product_id && <p className="text-sm text-muted">This plant has been deleted from the shop.</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                    <QtyStepper
                      size="sm"
                      name={line.name}
                      value={line.quantity}
                      max={MAX_PER_LINE}
                      disabled={Boolean(saving)}
                      onChange={(quantity) => setLine(line.key, { quantity })}
                    />
                    <label className="flex items-center gap-2 text-sm text-muted">
                      <span>₹ each</span>
                      <input
                        className="field field-sm tabular w-24"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={line.unit_price}
                        onChange={(event) => setLine(line.key, { unit_price: event.target.value })}
                        aria-label={`Price of each ${line.name} in rupees`}
                        aria-invalid={line.unit_price === '' || !(Number(line.unit_price) >= 0) ? 'true' : undefined}
                        disabled={Boolean(saving)}
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-btn ml-auto size-9 text-muted hover:bg-error-soft hover:text-error"
                      onClick={() => setLines((list) => list.filter((l) => l.key !== line.key))}
                      disabled={lines.length === 1 || Boolean(saving)}
                      aria-label={`Remove ${line.name} from this order`}
                      title={lines.length === 1 ? 'An order needs at least one plant' : undefined}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-3">
            <label className="label" htmlFor="oe-add">
              Add a plant
            </label>
            <select
              id="oe-add"
              className="field field-sm"
              value=""
              onChange={(event) => addPlant(event.target.value)}
              disabled={catalogue.loading || Boolean(saving)}
            >
              <option value="">{catalogue.loading ? 'Loading plants…' : 'Choose a plant to add'}</option>
              {plants.map((plant) => (
                <option key={plant.id} value={plant.id} disabled={plant.stock_qty === 0 && !lines.some((l) => l.product_id === plant.id)}>
                  {plant.name} ({rupees(plant.selling_price)}, {plant.stock_qty === 0 ? 'out of stock' : `${plant.stock_qty} in stock`})
                </option>
              ))}
            </select>
          </div>

          <p className="tabular mt-4 flex items-baseline justify-between rounded-field bg-paper-2 px-4 py-3">
            <span className="text-ink-2">{plural(plantCount, 'plant')}</span>
            <span className="price text-xl">{rupees(total)}</span>
          </p>
        </section>

        {/* ---- Free gift ---- */}
        <section aria-labelledby="oe-gift">
          <h3 id="oe-gift" className="font-sans text-[0.9375rem] font-semibold text-ink">
            Free gift
          </h3>
          <div className="mt-3 flex gap-2">
            <Gift size={20} className="mt-2.5 shrink-0 text-accent" aria-hidden="true" />
            <input
              className="field field-sm min-w-0 flex-1"
              type="text"
              maxLength={300}
              value={form.gift_note}
              onChange={set('gift_note')}
              placeholder="No free gift on this order"
              aria-label="Free gift on this order"
              aria-describedby="oe-gift-help"
            />
          </div>
          <p id="oe-gift-help" className="help">
            {suggestion && !form.gift_note.trim() ? (
              <>
                With {plural(plantCount, 'plant')} this order earns a gift.{' '}
                <button type="button" className="link-quiet" onClick={() => setForm((f) => ({ ...f, gift_note: suggestion }))}>
                  Add it
                </button>
              </>
            ) : !suggestion && form.gift_note.trim() ? (
              `With ${plural(plantCount, 'plant')} this order no longer reaches a running offer. Clear the line if the gift is not being sent.`
            ) : (
              'You can write which plant you are sending, for your own record.'
            )}
          </p>
        </section>

        {/* ---- Customer ---- */}
        <section aria-labelledby="oe-customer">
          <h3 id="oe-customer" className="font-sans text-[0.9375rem] font-semibold text-ink">
            Customer and delivery
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="oe-name">
                Name
              </label>
              <input id="oe-name" className="field field-sm" type="text" maxLength={120} value={form.customer_name} onChange={set('customer_name')} />
            </div>
            <div>
              <label className="label" htmlFor="oe-phone">
                Mobile number
              </label>
              <input id="oe-phone" className="field field-sm tabular" type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="oe-address">
                Address
              </label>
              <textarea id="oe-address" className="field field-sm" rows={2} maxLength={500} value={form.address} onChange={set('address')} />
            </div>
            <div>
              <label className="label" htmlFor="oe-city">
                City
              </label>
              <input id="oe-city" className="field field-sm" type="text" maxLength={80} value={form.city} onChange={set('city')} />
            </div>
            <div>
              <label className="label" htmlFor="oe-pincode">
                PIN code
              </label>
              <input id="oe-pincode" className="field field-sm tabular" type="text" inputMode="numeric" maxLength={6} value={form.pincode} onChange={set('pincode')} />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="oe-tracking">
                DTDC tracking ID <span className="font-normal text-muted">(optional)</span>
              </label>
              <input id="oe-tracking" className="field field-sm tabular" type="text" maxLength={40} value={form.tracking_id} onChange={set('tracking_id')} aria-describedby="oe-tracking-help" />
              <p id="oe-tracking-help" className="help">
                Add it after dispatch and the customer sees it under My orders, with a link to track the parcel.
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="oe-notes">
                Note on the order
              </label>
              <textarea id="oe-notes" className="field field-sm" rows={2} maxLength={1000} value={form.notes} onChange={set('notes')} aria-describedby="oe-notes-help" />
              <p id="oe-notes-help" className="help">
                The customer can read this note on their order, so keep private remarks out of it.
              </p>
            </div>
          </div>
        </section>

        <p className="help" data-tone="error" role="alert">
          {saveError}
        </p>
      </div>
    </Drawer>
  );
}

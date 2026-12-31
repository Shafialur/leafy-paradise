import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LoaderCircle, Lock, PackageX, QrCode, ShoppingBag, Trash2 } from 'lucide-react';
import api from '../lib/api';
import useTitle from '../hooks/useTitle';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useOffers } from '../context/OffersContext';
import PlantImage from '../components/PlantImage';
import PageNav from '../components/PageNav';
import QtyStepper from '../components/QtyStepper';
import OfferProgress from '../components/OfferProgress';
import MinimumNudge from '../components/MinimumNudge';
import PaymentChoice from '../components/PaymentChoice';
import { EmptyState } from '../components/StateBlocks';
import { rupees } from '../lib/format';
import { loadRazorpay } from '../lib/razorpay';
import { onlineSoon, policy, site } from '../lib/site';

function normalisePhone(value) {
  let digits = String(value).replace(/[\s\-()+]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

// The same rules the API enforces, so most mistakes are caught before sending.
const RULES = {
  customer_name: (v) => (v.trim() ? '' : 'Enter the name of the person receiving the plants.'),
  phone: (v) => (/^[6-9]\d{9}$/.test(normalisePhone(v)) ? '' : 'Enter a 10-digit Indian mobile number.'),
  address: (v) => (v.trim().length >= 5 ? '' : 'Enter the house number, street and area.'),
  city: (v) => (v.trim() ? '' : 'Enter the city or town.'),
  pincode: (v) => (/^[1-9]\d{5}$/.test(v.trim()) ? '' : 'Enter the 6-digit PIN code.'),
  notes: () => '',
};
const FIELD_ORDER = ['customer_name', 'phone', 'address', 'city', 'pincode'];

// WhatsApp is chosen to begin with. A customer who paid online last time gets that again.
const WAY_KEY = 'lp_pay_way';
function rememberedWay() {
  try {
    return localStorage.getItem(WAY_KEY) === 'online' ? 'online' : 'whatsapp';
  } catch {
    return 'whatsapp';
  }
}

export default function CheckoutPage() {
  useTitle('Checkout');
  const navigate = useNavigate();
  const { user, checking, openAuth } = useAuth();
  const { cart, loading: cartLoading, clearLocal, refresh, setQuantity, remove, isBusy } = useCart();
  const { checkout: rules, ready: rulesKnown } = useOffers();
  const formRef = useRef(null);

  const [form, setForm] = useState({ customer_name: '', phone: '', address: '', city: '', pincode: '', notes: '' });
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState(null);
  const [way, setWay] = useState(rememberedWay);

  // With online payment switched off there is one way to pay, and nothing to choose.
  const payOnline = rules.online_payment && way === 'online';
  // Until it is switched on, the online card is shown as on its way (once the shop has said it really is off).
  const onlineComing = rulesKnown && !rules.online_payment && onlineSoon.announce;

  function chooseWay(next) {
    setWay(next);
    try {
      localStorage.setItem(WAY_KEY, next);
    } catch {
      /* Private browsing: the choice still holds for this order. */
    }
  }

  // Fetch Razorpay's window while the address is being typed, so it opens at once.
  useEffect(() => {
    if (payOnline) loadRazorpay().catch(() => {});
  }, [payOnline]);

  // Start with what the account already knows.
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      customer_name: f.customer_name || user.name || '',
      phone: f.phone || user.phone || '',
    }));
  }, [user]);

  const errors = Object.fromEntries(Object.keys(RULES).map((key) => [key, RULES[key](form[key])]));
  const errorFor = (key) => (touched[key] ? errors[key] : '');

  const bind = (key) => ({
    id: `co-${key}`,
    name: key,
    value: form[key],
    onChange: (event) => setForm((f) => ({ ...f, [key]: event.target.value })),
    onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
    'aria-invalid': errorFor(key) ? 'true' : undefined,
    'aria-describedby': `co-${key}-help`,
  });

  async function onSubmit(event) {
    event.preventDefault();
    setTouched(Object.fromEntries(FIELD_ORDER.map((key) => [key, true])));
    const firstBad = FIELD_ORDER.find((key) => errors[key]);
    if (firstBad) {
      formRef.current?.querySelector(`#co-${firstBad}`)?.focus();
      return;
    }

    setSubmitting(true);
    setFailure(null);
    try {
      const { data } = await api.post('/orders', {
        customer_name: form.customer_name.trim(),
        phone: normalisePhone(form.phone),
        address: form.address.trim(),
        city: form.city.trim(),
        pincode: form.pincode.trim(),
        notes: form.notes.trim() || undefined,
      });
      clearLocal();
      // The order is saved either way. Paying online happens on its own page, which opens
      // Razorpay straight away, so a payment that is interrupted can simply be picked up again.
      navigate(`/order/${data.order.order_code}`, {
        replace: true,
        state: { order: data.order, whatsappText: data.whatsapp.text, pay: payOnline },
      });
    } catch (err) {
      setFailure(err);
      setSubmitting(false);
      // Stock may have changed since the cart was loaded.
      if (err.status === 409) refresh();
    }
  }

  if (!user && !checking) {
    return (
      <div className="shell pb-16 pt-8 lg:pt-12">
        <PageNav />
        <EmptyState
          icon={ShoppingBag}
          title="Sign in to check out"
          action={
            <button type="button" className="btn btn-primary" onClick={() => openAuth({ reason: 'Sign in to check out.' })}>
              Sign in
            </button>
          }
        >
          Your cart and orders are kept with your account.
        </EmptyState>
      </div>
    );
  }

  const { items, summary, minimum } = cart;
  const available = items.filter((item) => item.is_available);
  // Under the shop's smallest order: the summary shows how to finish it, and the order waits.
  const short = Boolean(minimum) && !minimum.reached;

  if (!cartLoading && !checking && items.length === 0) {
    return (
      <div className="shell pb-16 pt-8 lg:pt-12">
        <PageNav />
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          action={
            <Link to="/plants" className="btn btn-primary">
              Browse plants
            </Link>
          }
        >
          Add a plant or two, then come back to check out.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="shell pb-24 pt-4 lg:pt-5">
      <PageNav className="mb-2" />
      <h1 className="text-page">Checkout</h1>
      <p className="mt-1.5 max-w-[60ch] text-ink-2">
        {rules.online_payment
          ? 'Tell us where to send your plants and choose how to pay. We dispatch the day after your payment.'
          : 'Tell us where to send your plants. After you place the order you pay by QR code on WhatsApp, and then we dispatch.'}
      </p>

      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <form ref={formRef} id="checkout-form" onSubmit={onSubmit} noValidate className="lg:col-span-7">
          <h2 className="text-title">Delivery address</h2>

          <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-customer_name">
                Full name
              </label>
              <input className="field" type="text" autoComplete="name" maxLength={120} required {...bind('customer_name')} />
              <p id="co-customer_name-help" className="help" data-tone="error">
                {errorFor('customer_name')}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-phone">
                Mobile number
              </label>
              <input className="field tabular" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required {...bind('phone')} />
              <p id="co-phone-help" className="help" data-tone={errorFor('phone') ? 'error' : undefined}>
                {errorFor('phone') || 'We message this number on WhatsApp about your delivery.'}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-address">
                Address
              </label>
              <textarea className="field" rows={3} autoComplete="street-address" maxLength={500} required {...bind('address')} />
              <p id="co-address-help" className="help" data-tone={errorFor('address') ? 'error' : undefined}>
                {errorFor('address') || 'House or flat number, street, area and a landmark.'}
              </p>
            </div>

            <div>
              <label className="label" htmlFor="co-city">
                City
              </label>
              <input className="field" type="text" autoComplete="address-level2" maxLength={80} required {...bind('city')} />
              <p id="co-city-help" className="help" data-tone="error">
                {errorFor('city')}
              </p>
            </div>

            <div>
              <label className="label" htmlFor="co-pincode">
                PIN code
              </label>
              <input className="field tabular" type="text" inputMode="numeric" autoComplete="postal-code" maxLength={6} required {...bind('pincode')} />
              <p id="co-pincode-help" className="help" data-tone="error">
                {errorFor('pincode')}
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-notes">
                Note for the nursery <span className="font-normal text-muted">(optional)</span>
              </label>
              <textarea className="field" rows={2} maxLength={1000} {...bind('notes')} />
              <p id="co-notes-help" className="help">
                Pot preference, a good time to call, or anything else we should know.
              </p>
            </div>
          </div>

          {(rules.online_payment || onlineComing) && (
            <section className="mt-8">
              <h2 id="pay-title" className="text-title">
                {rules.online_payment ? 'How would you like to pay?' : 'How you pay'}
              </h2>
              <p className="mt-1.5 text-ink-2">
                {rules.online_payment
                  ? 'Two safe ways. Pick the one that suits you, and we dispatch as soon as you have paid.'
                  : 'By QR code on WhatsApp for now. Paying online, right here, is on its way.'}
              </p>
              <PaymentChoice
                value={rules.online_payment ? way : 'whatsapp'}
                onChange={chooseWay}
                soon={!rules.online_payment}
                labelledBy="pay-title"
                disabled={submitting}
                className="mt-5"
              />
            </section>
          )}
        </form>

        <aside className="lg:col-span-5" aria-labelledby="summary-title">
          <div className="card p-5 sm:p-6 lg:sticky lg:top-28">
            <h2 id="summary-title" className="text-title">
              Your order
            </h2>

            <ul className="mt-5 divide-y divide-rule">
              {items.map((item) => (
                <li
                  key={item.product_id}
                  className={`flex gap-4 py-4 first:pt-0 ${isBusy(item.product_id) ? 'opacity-60' : ''} transition-opacity duration-150`}
                >
                  <PlantImage src={item.image_url} alt="" widths={[140]} sizes="64px" className="size-16 shrink-0 rounded-inner" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0">
                        <span className="block truncate font-semibold text-ink">{item.name}</span>
                        <span className="tabular block text-sm text-muted">{rupees(item.selling_price)} each</span>
                      </p>
                      <p className={`tabular shrink-0 font-semibold ${item.is_available ? 'text-ink' : 'text-muted line-through'}`}>
                        {rupees(item.line_total)}
                      </p>
                    </div>
                    {item.problem && <p className="mt-1 text-sm font-semibold text-error">{item.problem}</p>}
                    {/* Changing the count here updates the line, the saving and the total straight away. */}
                    <div className="mt-2 flex items-center justify-between">
                      <QtyStepper
                        size="sm"
                        name={item.name}
                        value={item.quantity}
                        max={Math.min(item.stock_qty, 50)}
                        disabled={isBusy(item.product_id) || submitting}
                        onChange={(next) => setQuantity(item.product_id, next)}
                      />
                      <button
                        type="button"
                        className="icon-btn size-9 text-muted"
                        disabled={isBusy(item.product_id) || submitting}
                        onClick={() => remove(item.product_id)}
                        aria-label={`Remove ${item.name} from the order`}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t border-rule pt-4">
              {summary.savings > 0 && (
                <>
                  <div className="flex justify-between text-sm text-muted">
                    <dt>Retail MRP</dt>
                    <dd className="mrp">{rupees(summary.total_retail)}</dd>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-accent-deep">
                    <dt>You save</dt>
                    <dd className="tabular">{rupees(summary.savings)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-baseline justify-between">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="price text-2xl">{rupees(summary.total_amount)}</dd>
              </div>
            </dl>

            {failure && (
              <div className="mt-4 rounded-field bg-error-soft p-4 text-sm text-error" role="alert">
                <p className="font-semibold">{failure.message}</p>
                {Array.isArray(failure.details) && (
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {failure.details.map((d) => (
                      <li key={d.product_id}>
                        {d.name}: {d.problem}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* A small order is helped over the line here, with plants that finish it in one tap. */}
            <MinimumNudge minimum={minimum} className="mt-5" />

            <OfferProgress offer={cart.offer} className="mt-5" />

            {/* The two rules of buying, said plainly right where the order is placed. */}
            <ul className="mt-5 space-y-2.5 rounded-field bg-mint p-4 text-sm text-ink">
              <li className="flex gap-2.5">
                {payOnline ? (
                  <>
                    <Lock size={18} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                    <span>
                      You pay next, in Razorpay's secure window: any UPI app, card or netbanking. {site.courier.name} collects your plants the day after you pay.
                    </span>
                  </>
                ) : (
                  <>
                    <QrCode size={18} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                    <span>
                      You pay next, on WhatsApp. {site.ownerFirst} sends the Leafy Paradise QR code, and {site.courier.name} collects your plants the day after you pay.
                    </span>
                  </>
                )}
              </li>
              <li className="flex gap-2.5">
                <PackageX size={18} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                <span>{policy.returns} Please check your order before placing it.</span>
              </li>
            </ul>

            {short && !summary.has_unavailable_items ? (
              <Link to="/plants" className="btn btn-primary mt-5 w-full">
                Add more plants
              </Link>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                className="btn btn-primary mt-5 w-full"
                disabled={submitting || summary.has_unavailable_items || available.length === 0}
                aria-busy={submitting}
              >
                {submitting ? (
                  <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                ) : (
                  payOnline && <Lock size={18} aria-hidden="true" />
                )}
                {payOnline ? (
                  <span>
                    Pay <span className="tabular">{rupees(summary.total_amount)}</span>
                  </span>
                ) : (
                  'Place order'
                )}
              </button>
            )}
            {summary.has_unavailable_items ? (
              <p className="mt-3 text-center text-sm text-muted">Remove or reduce the highlighted plants to continue.</p>
            ) : (
              short && (
                <p className="mt-3 text-center text-sm text-muted">
                  <span className="tabular">{rupees(minimum.remaining)}</span> more and you can place this order.
                </p>
              )
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

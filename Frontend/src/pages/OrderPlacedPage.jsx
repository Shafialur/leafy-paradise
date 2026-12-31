import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { BadgeCheck, CircleCheck, LoaderCircle, Lock } from 'lucide-react';
import api from '../lib/api';
import useApi from '../hooks/useApi';
import useTitle from '../hooks/useTitle';
import { useAuth } from '../context/AuthContext';
import OrderSummary from '../components/OrderSummary';
import PageNav from '../components/PageNav';
import InstagramCard from '../components/InstagramCard';
import StatusBadge from '../components/StatusBadge';
import TrackingNote from '../components/TrackingNote';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { ErrorState } from '../components/StateBlocks';
import NotFound from './NotFound';
import { buildOrderMessage, buildPaidMessage } from '../lib/orderMessage';
import { formatDateTime, rupees } from '../lib/format';
import { payForOrder } from '../lib/razorpay';
import { paidBy, site, whatsappLink } from '../lib/site';

/**
 * The page a customer lands on after placing an order, and comes back to for
 * paying it. What it shows follows the order:
 *   paid online            the receipt, and what happens next
 *   pending, online chosen "one step left": pay now, or switch to WhatsApp
 *   pending, WhatsApp      send the order to the nursery for the QR code
 *   anything later         where the order is now
 */
export default function OrderPlacedPage() {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, checking } = useAuth();
  useTitle(`Order ${code}`);

  // Straight after checkout the order arrives with the navigation; on a direct visit we look it up.
  const carried = location.state?.order?.order_code === code ? location.state.order : null;
  const { data, loading, error, retry } = useApi(!carried && user ? '/orders' : null, { limit: 50 });
  const order = carried || data?.orders.find((o) => o.order_code === code);

  const [paying, setPaying] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [payNote, setPayNote] = useState(null); // { tone: 'error' | 'info', text }
  // Did this customer choose to pay online? Then that button leads; WhatsApp stays beside it.
  const choseOnline = Boolean(location.state?.pay || location.state?.triedOnline);

  /** Keep the newest copy of the order with this page, so a reload shows it too. */
  const keep = useCallback(
    (next, extra = {}) => {
      navigate(location.pathname, { replace: true, state: { ...location.state, order: next, pay: false, ...extra } });
    },
    [navigate, location.pathname, location.state]
  );

  const pay = useCallback(async () => {
    setPaying(true);
    setPayNote(null);
    try {
      const result = await payForOrder(code);
      if (result.status === 'paid') keep(result.order);
    } catch (err) {
      setPayNote({ tone: 'error', text: err.message });
    } finally {
      setPaying(false);
    }
  }, [code, keep]);

  // Arriving from "Pay" at checkout (or from My orders): open Razorpay once, by itself.
  const opened = useRef(false);
  useEffect(() => {
    if (!location.state?.pay || !order || opened.current) return;
    opened.current = true;
    // The flag is used up here, so reloading this page never opens the payment window on its own.
    keep(order, { triedOnline: true });
    if (order.payment?.can_pay_online) pay();
  }, [location.state, order, keep, pay]);

  // Coming back to an unpaid order: the money may have arrived while this page was closed
  // (paid in the UPI app, the browser tab lost). Ask once, quietly.
  const asked = useRef(false);
  useEffect(() => {
    if (!order || asked.current || opened.current || location.state?.pay) return;
    if (order.status !== 'Pending' || !order.payment?.can_pay_online) return;
    asked.current = true;
    api
      .post(`/orders/${encodeURIComponent(code)}/payment/sync`)
      .then(({ data: fresh }) => {
        if (fresh.order.status !== order.status || fresh.order.payment.status !== order.payment.status) keep(fresh.order);
      })
      .catch(() => {});
  }, [order, code, keep, location.state]);

  async function checkPayment() {
    setCheckingPayment(true);
    setPayNote(null);
    try {
      const { data: fresh } = await api.post(`/orders/${encodeURIComponent(code)}/payment/sync`);
      keep(fresh.order);
      if (fresh.order.payment.status !== 'paid') {
        setPayNote({ tone: 'info', text: 'No payment has reached us for this order yet. If you paid a moment ago, give it a minute and check again.' });
      }
    } catch (err) {
      setPayNote({ tone: 'error', text: err.message });
    } finally {
      setCheckingPayment(false);
    }
  }

  if (!carried && !user && !checking) return <NotFound />;
  if (error) {
    return (
      <div className="shell py-16">
        <ErrorState message={error.message} onRetry={retry} />
      </div>
    );
  }
  if (!order) {
    if (loading || checking) {
      return (
        <div className="shell max-w-2xl py-16" aria-busy="true">
          <div className="skeleton h-12 w-3/4" />
          <div className="skeleton mt-6 h-64 rounded-card" />
        </div>
      );
    }
    return <NotFound />;
  }

  const firstName = site.ownerFirst;
  const courier = site.courier.name;
  const payment = order.payment || { status: 'none', can_pay_online: false };
  const paid = payment.status === 'paid';
  const pending = order.status === 'Pending';
  const message = location.state?.whatsappText || buildOrderMessage(order);
  const codeText = <span className="tabular whitespace-nowrap">{order.order_code}</span>;

  const payButton = (className) => (
    <button type="button" className={className} onClick={pay} disabled={paying} aria-busy={paying}>
      {paying ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : <Lock size={20} aria-hidden="true" />}
      <span>
        Pay <span className="tabular">{rupees(order.total_amount)}</span> online
      </span>
    </button>
  );
  const note = payNote && (
    <p
      className={`mt-4 rounded-field p-4 text-sm ${payNote.tone === 'error' ? 'bg-error-soft text-error' : 'bg-paper-2 text-ink-2'}`}
      role={payNote.tone === 'error' ? 'alert' : 'status'}
    >
      {payNote.text}
    </p>
  );

  let top;
  if (paid && order.status !== 'Cancelled') {
    top = (
      <div data-view="paid">
        <BadgeCheck size={44} strokeWidth={1.5} className="text-leaf" aria-hidden="true" />
        <h1 className="mt-5 text-section">Payment received. Order {codeText} is confirmed</h1>
        <p className="mt-4 text-lead text-ink-2">
          Thank you. {firstName} packs your plants at the nursery, and {courier} collects them the next day.
        </p>

        {/* The receipt: what was paid, how and when, and the ID to quote if anything needs looking up. */}
        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 rounded-card bg-mint p-5 sm:grid-cols-3 sm:p-6">
          <div>
            <dt className="text-sm text-ink-2">You paid</dt>
            <dd className="price mt-0.5 text-2xl leading-tight">{rupees(payment.amount)}</dd>
          </div>
          <div>
            <dt className="text-sm text-ink-2">Paid by</dt>
            <dd className="mt-0.5 text-lg font-semibold text-ink">{paidBy(payment.method)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-ink-2">Paid on</dt>
            <dd className="tabular mt-0.5 text-lg font-semibold text-ink">{formatDateTime(payment.paid_at)}</dd>
          </div>
          <div className="col-span-2 min-w-0 border-t border-leaf/20 pt-4 sm:col-span-3">
            <dt className="text-sm text-ink-2">Payment ID</dt>
            <dd className="tabular mt-0.5 select-all break-all font-semibold text-ink">{payment.payment_id}</dd>
          </div>
        </dl>

        <ol className="mt-8 space-y-3" aria-label="What happens next">
          {[
            `${firstName} packs your plants at the nursery.`,
            `${courier} collects them the next day.`,
            `Your ${courier} tracking ID arrives on WhatsApp, and under My orders.`,
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-3 text-ink">
              <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-field text-sm font-semibold text-field-ink">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
          <a className="btn btn-quiet w-full sm:w-auto" href={whatsappLink(buildPaidMessage(order))} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={18} />
            Message {firstName} on WhatsApp
          </a>
          <p className="text-sm text-muted">Only if you have a question. Your order is already confirmed.</p>
        </div>
      </div>
    );
  } else if (pending && payment.can_pay_online && (choseOnline || payment.status === 'started')) {
    top = (
      <div data-view="pay">
        <CircleCheck size={44} strokeWidth={1.5} className="text-leaf" aria-hidden="true" />
        <h1 className="mt-5 text-section">Order {codeText} is saved</h1>
        <p className="mt-4 text-lead text-ink-2">
          One step left: your payment. Your plants are held for you, and we dispatch the day after you pay.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {payButton('btn btn-primary min-h-14 w-full whitespace-nowrap px-3 sm:text-lg')}
          <a className="btn btn-quiet min-h-14 w-full whitespace-nowrap px-3 sm:text-lg" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={20} />
            Pay on WhatsApp
          </a>
        </div>
        <p className="mt-3 text-sm text-muted">
          Online takes any UPI app, card or netbanking, secured by Razorpay. On WhatsApp, {firstName} sends you the {site.name} QR code.
        </p>
        {note}
        <p className="mt-5 text-sm text-ink-2">
          Already paid?{' '}
          <button type="button" className="link-quiet" onClick={checkPayment} disabled={checkingPayment} aria-busy={checkingPayment}>
            {checkingPayment ? 'Checking…' : 'Check my payment'}
          </button>
        </p>
      </div>
    );
  } else if (pending) {
    top = (
      <div data-view="whatsapp">
        <CircleCheck size={44} strokeWidth={1.5} className="text-leaf" aria-hidden="true" />
        <h1 className="mt-5 text-section">Order {codeText} is saved</h1>
        <p className="mt-4 text-lead text-ink-2">
          Now send it to {firstName} on WhatsApp. She replies with the {site.name} QR code, and your plants are dispatched once you pay.
        </p>

        <a
          className="btn btn-primary mt-8 min-h-14 w-full whitespace-nowrap px-3 text-sm min-[380px]:text-base sm:px-8 sm:text-lg"
          href={whatsappLink(message)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon size={22} />
          Confirm & Dispatch on WhatsApp
        </a>
        <p className="mt-3 text-center text-sm text-muted">Opens WhatsApp with your order code, plants and total already written.</p>

        {payment.can_pay_online && (
          <>
            {payButton('btn btn-quiet mt-4 min-h-14 w-full whitespace-nowrap px-3 sm:text-lg')}
            <p className="mt-3 text-center text-sm text-muted">Or pay right now with any UPI app, card or netbanking.</p>
            {note}
          </>
        )}

        <ol className="mt-8 space-y-3 rounded-card bg-mint p-5 sm:p-6" aria-label="What happens next">
          {[
            'Send the order on WhatsApp with the button above.',
            `${firstName} replies with the ${site.name} QR code.`,
            'Scan the code and pay.',
            `We dispatch your plants the next day by ${courier}.`,
            `Your ${courier} tracking ID arrives on WhatsApp.`,
          ].map((step, i) => (
            <li key={step} className="flex items-start gap-3 text-ink">
              <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-field text-sm font-semibold text-field-ink">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  } else {
    // Confirmed by hand, on its way, delivered or cancelled: say where it stands.
    top = (
      <div data-view="status">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-section">Order {codeText}</h1>
          <StatusBadge status={order.status} />
        </div>
        <p className="mt-3 text-ink-2">Placed on {formatDateTime(order.created_at)}.</p>
        <TrackingNote order={order} />
        {order.status === 'Cancelled' && (
          <p className="mt-5 rounded-field bg-paper-2 p-4 text-sm text-ink-2">
            {paid ? (
              <>
                This order was cancelled after your payment of <span className="tabular">{rupees(payment.amount)}</span> arrived. {firstName} will refund it.{' '}
              </>
            ) : (
              'This order was cancelled. '
            )}
            <a className="link-quiet" href={whatsappLink(`Hi ${site.name}, I am writing about my cancelled order ${order.order_code}.`)} target="_blank" rel="noopener noreferrer">
              Message us on WhatsApp
            </a>{' '}
            if you have a question.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="shell max-w-2xl pb-24 pt-10 lg:pt-16">
      <PageNav className="mb-8" />
      {top}

      <section className="card mt-8 p-5 sm:p-6" aria-labelledby="summary-title">
        <h2 id="summary-title" className="text-title">
          What you ordered
        </h2>
        <div className="mt-5">
          <OrderSummary order={order} />
        </div>
      </section>

      <InstagramCard className="mt-8" />

      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/plants" className="btn btn-quiet">
          Keep shopping
        </Link>
        <Link to="/orders" className="btn btn-quiet">
          View my orders
        </Link>
      </div>
    </div>
  );
}

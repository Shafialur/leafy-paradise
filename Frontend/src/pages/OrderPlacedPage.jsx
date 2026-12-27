import { Link, useLocation, useParams } from 'react-router';
import { CircleCheck } from 'lucide-react';
import useApi from '../hooks/useApi';
import useTitle from '../hooks/useTitle';
import { useAuth } from '../context/AuthContext';
import OrderSummary from '../components/OrderSummary';
import PageNav from '../components/PageNav';
import InstagramCard from '../components/InstagramCard';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { ErrorState } from '../components/StateBlocks';
import NotFound from './NotFound';
import { buildOrderMessage } from '../lib/orderMessage';
import { site, whatsappLink } from '../lib/site';

export default function OrderPlacedPage() {
  const { code } = useParams();
  const location = useLocation();
  const { user, checking } = useAuth();
  useTitle(`Order ${code}`);

  // Straight after checkout the order arrives with the navigation; on a reload we look it up.
  const fresh = location.state?.order?.order_code === code ? location.state.order : null;
  const { data, loading, error, retry } = useApi(!fresh && user ? '/orders' : null, { limit: 50 });
  const order = fresh || data?.orders.find((o) => o.order_code === code);

  if (!fresh && !user && !checking) return <NotFound />;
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

  const message = location.state?.whatsappText || buildOrderMessage(order);
  const firstName = site.owner.split(' ')[0];

  return (
    <div className="shell max-w-2xl pb-24 pt-10 lg:pt-16">
      <PageNav className="mb-8" />
      <CircleCheck size={44} strokeWidth={1.5} className="text-leaf" aria-hidden="true" />
      <h1 className="mt-5 text-section">
        Order <span className="tabular whitespace-nowrap">{order.order_code}</span> is saved
      </h1>
      <p className="mt-4 text-lead text-ink-2">
        Now send it to {firstName} on WhatsApp. She replies with the Leafy Paradise QR code, and your plants are dispatched once you pay.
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
      <p className="mt-3 text-center text-sm text-muted">
        Opens WhatsApp with your order code, plants and total already written.
      </p>

      <ol className="mt-8 space-y-3 rounded-card bg-mint p-5 sm:p-6" aria-label="What happens next">
        {[
          'Send the order on WhatsApp with the button above.',
          `${firstName} replies with the Leafy Paradise QR code.`,
          'Scan the code and pay.',
          `We dispatch your plants the next day by ${site.courier.name}.`,
          `Your ${site.courier.name} tracking ID arrives on WhatsApp.`,
        ].map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-ink">
            <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-field text-sm font-semibold text-field-ink">
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>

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

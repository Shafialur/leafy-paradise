import { Link } from 'react-router';
import { Lock, Package } from 'lucide-react';
import useApi from '../hooks/useApi';
import useTitle from '../hooks/useTitle';
import { useAuth } from '../context/AuthContext';
import OrderSummary from '../components/OrderSummary';
import PageNav from '../components/PageNav';
import PaidTag from '../components/PaidTag';
import StatusBadge from '../components/StatusBadge';
import TrackingNote from '../components/TrackingNote';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { EmptyState, ErrorState } from '../components/StateBlocks';
import { buildOrderMessage } from '../lib/orderMessage';
import { formatDate, rupees } from '../lib/format';
import { whatsappLink } from '../lib/site';

export default function OrdersPage() {
  useTitle('My orders');
  const { user, checking, openAuth } = useAuth();
  const { data, loading, error, retry } = useApi(user ? '/orders' : null, { limit: 50 });
  const orders = data?.orders || [];

  let body;
  if (!user && !checking) {
    body = (
      <EmptyState
        icon={Package}
        title="Sign in to see your orders"
        action={
          <button type="button" className="btn btn-primary" onClick={() => openAuth({ reason: 'Sign in to see your orders.' })}>
            Sign in
          </button>
        }
      >
        Orders are kept with your account.
      </EmptyState>
    );
  } else if (error) {
    body = <ErrorState message={error.message} onRetry={retry} />;
  } else if (loading || checking) {
    body = (
      <div className="mt-5 space-y-4" aria-busy="true">
        <div className="skeleton h-40 rounded-card" />
        <div className="skeleton h-40 rounded-card" />
      </div>
    );
  } else if (orders.length === 0) {
    body = (
      <EmptyState
        icon={Package}
        title="No orders yet"
        action={
          <Link to="/plants" className="btn btn-primary">
            Browse plants
          </Link>
        }
      >
        When you place an order it appears here with its status.
      </EmptyState>
    );
  } else {
    body = (
      <ul className="mt-5 space-y-5">
        {orders.map((order) => (
          <li key={order.id} className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
              <div>
                <h2 className="tabular text-title">{order.order_code}</h2>
                <p className="text-sm text-muted">Placed on {formatDate(order.created_at)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PaidTag order={order} />
                <StatusBadge status={order.status} />
              </div>
            </div>
            <div className="mt-4">
              <OrderSummary order={order} />
            </div>
            <TrackingNote order={order} />
            {order.status === 'Pending' && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
                {/* Both ways to pay, side by side. Online opens on the order's own page. */}
                {order.payment?.can_pay_online && (
                  <Link
                    className="btn btn-primary w-full whitespace-nowrap sm:w-auto"
                    to={`/order/${order.order_code}`}
                    state={{ order, pay: true }}
                  >
                    <Lock size={18} aria-hidden="true" />
                    <span>
                      Pay <span className="tabular">{rupees(order.total_amount)}</span> online
                    </span>
                  </Link>
                )}
                <a
                  className="btn btn-quiet w-full whitespace-nowrap sm:w-auto"
                  href={whatsappLink(buildOrderMessage(order))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsAppIcon size={18} />
                  Get the payment QR code
                </a>
                <p className="text-sm text-muted">Not paid yet. We dispatch once this order is paid.</p>
              </div>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="shell max-w-3xl pb-24 pt-4 lg:pt-5">
      <PageNav className="mb-2" />
      <h1 className="text-page">My orders</h1>
      {body}
    </div>
  );
}

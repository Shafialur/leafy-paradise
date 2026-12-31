import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import useApi from '../../hooks/useApi';
import useTitle from '../../hooks/useTitle';
import { useAuth } from '../../context/AuthContext';
import { formatDateTime, plural, rupees } from '../../lib/format';
import { ChatButton, StatusSelect } from './orderParts';
import { EmptyRow, ErrorRow, PageHeader, TableSkeleton } from './ui';

export default function Overview() {
  useTitle('Overview, admin');
  const { user } = useAuth();
  const stats = useApi('/admin/stats');
  const recent = useApi('/admin/orders', { limit: 6 });

  const [orders, setOrders] = useState(null);
  useEffect(() => {
    if (recent.data) setOrders(recent.data.orders);
  }, [recent.data]);

  // A status change can move an order in or out of "active", so refresh the counts.
  function onOrderChanged(updated) {
    setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)));
    stats.retry();
  }

  const s = stats.data;
  // The day's work first: what came in, what is waiting for money, what is ready to pack.
  const groups = [
    {
      title: 'Orders',
      cards: [
        {
          label: 'Orders today',
          value: s?.today_orders,
          note: s ? `${rupees(s.today_amount)} placed today` : '',
          to: '/admin/orders?date=today',
        },
        {
          label: 'Awaiting payment',
          value: s?.pending_orders,
          note: s ? `${rupees(s.pending_amount)} to collect` : '',
          to: '/admin/orders?status=Pending',
          tone: s?.pending_orders > 0 ? 'text-warn' : '',
        },
        {
          label: 'Ready to dispatch',
          value: s?.to_dispatch,
          note: 'Paid and confirmed',
          to: '/admin/orders?status=Confirmed',
          tone: s?.to_dispatch > 0 ? 'text-leaf' : '',
        },
        {
          label: 'Paid sales this month',
          value: s ? rupees(s.month_paid_amount) : undefined,
          note: 'From confirmed orders',
        },
      ],
    },
    {
      title: 'Shop',
      cards: [
        {
          label: 'Total plants',
          value: s?.total_products,
          note: s ? `${s.active_products} active in the shop` : '',
          to: '/admin/products',
        },
        {
          label: 'Out or low stock plants',
          value: s?.low_stock_count,
          note: s ? `${s.low_stock_threshold} or fewer left` : '',
          to: '/admin/products?show=low',
          tone: s?.low_stock_count > 0 ? 'text-accent-deep' : '',
        },
        {
          label: 'Active orders',
          value: s?.active_orders,
          note: 'Not yet delivered',
          to: '/admin/orders?status=active',
        },
        {
          label: 'Registered customers',
          value: s?.customer_count,
          note: 'Accounts created in the shop',
        },
      ],
    },
  ];

  return (
    <>
      <PageHeader title={`Hello, ${user?.name?.split(' ')[0] || 'there'}`} description="Today at the nursery" />

      {stats.error ? (
        <section className="card mt-5">
          <ErrorRow message={stats.error.message} onRetry={stats.retry} />
        </section>
      ) : (
        groups.map((group) => (
          <section key={group.title} className="mt-5" aria-label={group.title}>
            <h2 className="font-sans text-[0.9375rem] font-semibold text-ink-2">{group.title}</h2>
            <dl className="mt-2 grid grid-cols-2 gap-3 @4xl:grid-cols-4">
              {group.cards.map((card) => {
                const body = (
                  <>
                    <dt className="text-sm text-muted">{card.label}</dt>
                    <dd className="mt-1.5">
                      {card.value === undefined ? (
                        <span className="skeleton block h-7 w-16" />
                      ) : (
                        <span className={`tabular block text-2xl font-semibold leading-none ${card.tone || 'text-ink'}`}>{card.value}</span>
                      )}
                      <span className="mt-1.5 block min-h-5 text-sm text-muted">{card.note}</span>
                    </dd>
                  </>
                );
                return card.to ? (
                  <Link key={card.label} to={card.to} className="card block p-4 transition-colors duration-150 hover:border-leaf">
                    {body}
                  </Link>
                ) : (
                  <div key={card.label} className="card p-4">
                    {body}
                  </div>
                );
              })}
            </dl>
          </section>
        ))
      )}

      <section className="mt-6" aria-labelledby="recent-title">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-title" className="font-sans text-lg font-semibold text-ink">
            Recent orders
          </h2>
          <Link to="/admin/orders" className="link-quiet text-sm">
            All orders
          </Link>
        </div>

        <div className="card relative mt-3 overflow-x-auto">
          {recent.error ? (
            <ErrorRow message={recent.error.message} onRetry={recent.retry} />
          ) : !orders ? (
            <TableSkeleton rows={4} />
          ) : orders.length === 0 ? (
            <EmptyRow title="No orders yet">When a customer checks out, the order appears here straight away.</EmptyRow>
          ) : (
            <table className="table min-w-160">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Plants</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Chat</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link to={`/admin/orders?q=${order.order_code}`} className="tabular block font-semibold text-ink hover:underline">
                        {order.order_code}
                      </Link>
                      <span className="block text-sm text-muted">{formatDateTime(order.created_at)}</span>
                    </td>
                    <td>
                      <span className="block text-ink">{order.customer_name}</span>
                      <span className="tabular block text-sm text-muted">{order.phone}</span>
                    </td>
                    <td className="text-ink-2">{plural(order.items.reduce((n, item) => n + item.quantity, 0), 'plant')}</td>
                    <td className="num">
                      <span className="block font-semibold text-ink">{rupees(order.total_amount)}</span>
                      {order.payment?.status === 'paid' && <span className="block whitespace-nowrap text-[0.8125rem] font-semibold text-leaf">Paid online</span>}
                    </td>
                    <td>
                      <StatusSelect order={order} onChanged={onOrderChanged} />
                    </td>
                    <td>
                      <ChatButton order={order} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </>
  );
}

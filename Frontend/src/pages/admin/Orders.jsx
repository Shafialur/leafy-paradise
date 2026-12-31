import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BadgeCheck, ChevronDown, Download, Gift, Pencil, Printer, Search } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../hooks/useApi';
import useDebounced from '../../hooks/useDebounced';
import useTitle from '../../hooks/useTitle';
import { useToast } from '../../context/ToastContext';
import { plural, rupees } from '../../lib/format';
import { addressText, dayHeading, istDateTime, istDay, istTime, orderText, shiftDay } from '../../lib/orderText';
import { paidBy } from '../../lib/site';
import { downloadBlob } from '../../lib/download';
import { printOrders } from '../../lib/printOrders';
import { ChatButton, STATUSES, StatusSelect } from './orderParts';
import OrderEditor from './OrderEditor';
import { CopyButton, EmptyRow, ErrorRow, PageHeader, Spinner, TableSkeleton } from './ui';

const FILTERS = [{ value: '', label: 'All' }, { value: 'active', label: 'Active' }, ...STATUSES.map((s) => ({ value: s, label: s }))];
const DATES = [
  { value: '', label: 'Any date' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Choose dates' },
];
const PAGE_SIZE = 25;
const PRINT_LIMIT = 100;
// One line per order when the page has room for it; a compact card when it does not.
const COLS = '@4xl:grid-cols-[1.25rem_8.5rem_minmax(0,1fr)_5.5rem_6.5rem_9rem_10.5rem] @4xl:gap-x-3';

/** Turn a date choice into the Indian calendar days the API filters on. */
function dateRange(preset, from, to) {
  const today = istDay();
  if (preset === 'today') return { from: today, to: today };
  if (preset === 'yesterday') return { from: shiftDay(today, -1), to: shiftDay(today, -1) };
  if (preset === '7d') return { from: shiftDay(today, -6), to: today };
  if (preset === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  if (preset === 'custom') return { from: from || undefined, to: to || undefined };
  return {};
}

export default function Orders() {
  useTitle('Orders, admin');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const date = DATES.some((d) => d.value === params.get('date')) ? params.get('date') : '';
  const customFrom = params.get('from') || '';
  const customTo = params.get('to') || '';
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
  const range = dateRange(date, customFrom, customTo);

  // The search box updates the URL after a short pause, so the view can be shared or reloaded.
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

  const filters = { status: status || undefined, search: q || undefined, from: range.from, to: range.to };
  const { data, loading, error, retry } = useApi('/admin/orders', { ...filters, page, limit: PAGE_SIZE });

  const [orders, setOrders] = useState(null);
  useEffect(() => {
    if (data) setOrders(data.orders);
  }, [data]);
  const replaceOrder = (updated) => setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)));

  // Ticked orders (for downloading or printing just those) and opened rows.
  const [selected, setSelected] = useState(() => new Set());
  const [expanded, setExpanded] = useState(() => new Set());
  const viewKey = `${status}|${q}|${range.from}|${range.to}|${page}`;
  useEffect(() => {
    setSelected(new Set());
    setExpanded(new Set());
  }, [viewKey]);

  const toggleIn = (setter) => (id) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleSelected = toggleIn(setSelected);
  const toggleExpanded = toggleIn(setExpanded);

  const [editor, setEditor] = useState({ open: false, order: null });
  const [working, setWorking] = useState(''); // '' | 'download' | 'print'

  function setParam(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  const total = data?.pagination.total ?? 0;
  const totalPages = data?.pagination.total_pages ?? 1;
  const allOnPage = Boolean(orders?.length) && orders.every((o) => selected.has(o.id));

  // Orders arrive newest first; group them under the day they were placed.
  const groups = useMemo(() => {
    const byDay = new Map();
    for (const order of orders || []) {
      const day = istDay(order.created_at);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(order);
    }
    return [...byDay.entries()];
  }, [orders]);

  /** A CSV of the ticked orders, or of everything the current filters match. */
  async function download() {
    setWorking('download');
    try {
      const query = selected.size ? { ids: [...selected].join(',') } : filters;
      const response = await api.get('/admin/orders/export', { params: query, responseType: 'blob', timeout: 60000 });
      downloadBlob(response.data, `leafy-paradise-orders-${istDay()}.csv`);
      toast.success(`${plural(selected.size || total, 'order')} downloaded. The file opens in Excel.`);
    } catch {
      toast.error('The download did not start. Please try again.');
    } finally {
      setWorking('');
    }
  }

  /** Packing slips for the ticked orders, or for everything the filters match. */
  async function print() {
    setWorking('print');
    try {
      let list;
      if (selected.size) list = orders.filter((o) => selected.has(o.id));
      else if (total <= orders.length) list = orders;
      else {
        const { data: all } = await api.get('/admin/orders', { params: { ...filters, page: 1, limit: PRINT_LIMIT } });
        list = all.orders;
        if (total > PRINT_LIMIT) toast.info(`Printing the newest ${PRINT_LIMIT} orders. Tick orders or narrow the dates to print others.`);
      }
      printOrders(list);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking('');
    }
  }

  const filtered = Boolean(q || status || date);

  return (
    <>
      <PageHeader title="Orders" description="Newest first, grouped by the day they were placed." />

      <ul className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <li key={f.value || 'all'}>
            <button type="button" className="chip min-h-10" aria-pressed={status === f.value} onClick={() => setParam({ status: f.value })}>
              {f.label}
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="order-date" className="visually-hidden">
            Filter by date
          </label>
          <select id="order-date" className="field field-sm w-auto" value={date} onChange={(event) => setParam({ date: event.target.value, from: '', to: '' })}>
            {DATES.map((d) => (
              <option key={d.value || 'any'} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
        {date === 'custom' && (
          <>
            <div>
              <label htmlFor="order-from" className="label">
                From
              </label>
              <input id="order-from" type="date" className="field field-sm tabular" value={customFrom} max={customTo || istDay()} onChange={(event) => setParam({ from: event.target.value })} />
            </div>
            <div>
              <label htmlFor="order-to" className="label">
                To
              </label>
              <input id="order-to" type="date" className="field field-sm tabular" value={customTo} min={customFrom || undefined} max={istDay()} onChange={(event) => setParam({ to: event.target.value })} />
            </div>
          </>
        )}
        <div className="relative min-w-56 flex-1">
          <label htmlFor="order-search" className="visually-hidden">
            Search orders
          </label>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="order-search"
            type="search"
            className="field field-sm pl-9"
            placeholder="Code, name, phone or city"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="tabular text-sm text-ink-2" aria-live="polite">
          {!data ? (
            'Loading orders…'
          ) : selected.size ? (
            <>
              <strong className="font-semibold text-ink">{plural(selected.size, 'order')} ticked.</strong> Download and print use only these.{' '}
              <button type="button" className="link-quiet" onClick={() => setSelected(new Set())}>
                Clear
              </button>
            </>
          ) : (
            <>
              <strong className="font-semibold text-ink">
                {plural(total, 'order')}, {rupees(data.summary.total_amount)}.
              </strong>{' '}
              Tick orders to download or print only those.{' '}
              <button type="button" className="link-quiet @4xl:hidden" onClick={() => setSelected(new Set(orders.map((o) => o.id)))}>
                Tick all
              </button>
            </>
          )}
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-sm btn-quiet" onClick={download} disabled={!total || Boolean(working)} aria-busy={working === 'download'}>
            {working === 'download' ? <Spinner size={16} /> : <Download size={16} aria-hidden="true" />}
            Download CSV
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={print} disabled={!total || Boolean(working)} aria-busy={working === 'print'}>
            {working === 'print' ? <Spinner size={16} /> : <Printer size={16} aria-hidden="true" />}
            Print slips
          </button>
        </div>
      </div>

      <section className="card mt-3 overflow-hidden" aria-label="Orders">
        {error ? (
          <ErrorRow message={error.message} onRetry={retry} />
        ) : !orders ? (
          <TableSkeleton />
        ) : orders.length === 0 ? (
          <EmptyRow title={filtered ? 'No orders match this view' : 'No orders yet'}>
            {filtered ? 'Try another status or date, or clear the search.' : 'When a customer checks out, the order appears here straight away.'}
          </EmptyRow>
        ) : (
          <>
            <div className={`hidden items-center border-b border-rule px-4 py-2.5 text-[0.8125rem] font-semibold text-muted @4xl:grid ${COLS}`}>
              <input
                type="checkbox"
                className="size-4 accent-leaf"
                checked={allOnPage}
                onChange={() => setSelected(allOnPage ? new Set() : new Set(orders.map((o) => o.id)))}
                aria-label="Tick every order on this page"
              />
              <span>Order</span>
              <span>Customer</span>
              <span>Plants</span>
              <span className="text-right">Total</span>
              <span>Status</span>
              <span className="text-right">Actions</span>
            </div>

            <div className={`${loading ? 'opacity-60' : ''} transition-opacity duration-150`}>
              {groups.map(([day, list]) => (
                <div key={day}>
                  <div className="flex items-baseline justify-between gap-4 border-b border-rule bg-paper-2 px-4 py-2">
                    <h2 className="font-sans text-[0.9375rem] font-semibold text-ink">{dayHeading(day)}</h2>
                    <p className="tabular text-sm text-muted">
                      {plural(list.length, 'order')}, {rupees(list.reduce((sum, o) => sum + (o.status === 'Cancelled' ? 0 : o.total_amount), 0))}
                    </p>
                  </div>
                  <ul className="divide-y divide-rule border-b border-rule last:border-b-0">
                    {list.map((order) => (
                      <OrderRow
                        key={order.id}
                        order={order}
                        selected={selected.has(order.id)}
                        expanded={expanded.has(order.id)}
                        onSelect={() => toggleSelected(order.id)}
                        onToggle={() => toggleExpanded(order.id)}
                        onChanged={replaceOrder}
                        onEdit={() => setEditor({ open: true, order })}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-end gap-3" aria-label="Pages">
          <button type="button" className="btn btn-sm btn-quiet" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })}>
            Previous
          </button>
          <p className="tabular text-sm text-ink-2">
            Page {page} of {totalPages}
          </p>
          <button type="button" className="btn btn-sm btn-quiet" disabled={page >= totalPages} onClick={() => setParam({ page: String(page + 1) })}>
            Next
          </button>
        </nav>
      )}

      <OrderEditor
        open={editor.open}
        order={editor.order}
        onClose={() => setEditor((e) => ({ ...e, open: false }))}
        onSaved={(updated) => {
          replaceOrder(updated);
          setEditor((e) => ({ ...e, open: false }));
        }}
      />
    </>
  );
}

/** One order: a single line that opens to show the address, the plants and the totals. */
function OrderRow({ order, selected, expanded, onSelect, onToggle, onChanged, onEdit }) {
  const detailsId = `order-details-${order.id}`;
  const cancelled = order.status === 'Cancelled';
  const payment = order.payment || { status: 'none' };
  const paidOnline = payment.status === 'paid';

  return (
    <li data-order={order.order_code} className={selected ? 'bg-mint/50' : ''}>
      <div className={`grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-2 ${COLS}`}>
        <input type="checkbox" className="size-4 accent-leaf" checked={selected} onChange={onSelect} aria-label={`Tick order ${order.order_code}`} />

        <div className="min-w-0">
          <p className="tabular truncate font-semibold text-ink">{order.order_code}</p>
          <p className="tabular text-sm text-muted">{istTime(order.created_at)}</p>
        </div>

        <div className="col-span-3 min-w-0 @4xl:col-span-1">
          <p className="truncate font-semibold text-ink">{order.customer_name}</p>
          <p className="truncate text-sm text-muted">
            <a href={`tel:+91${order.phone}`} className="tabular hover:underline">
              {order.phone}
            </a>
            <span className="ml-2">{order.city}</span>
          </p>
        </div>

        <p className="col-span-2 flex items-center gap-1.5 text-ink-2 @4xl:col-span-1">
          <span className="tabular">{plural(order.plant_count, 'plant')}</span>
          {order.gift_note && (
            <span title="Free gift on this order" className="text-accent">
              <Gift size={15} aria-hidden="true" />
              <span className="visually-hidden">with a free gift</span>
            </span>
          )}
        </p>

        <p className="text-right leading-tight">
          <span className={`tabular block font-semibold ${cancelled ? 'text-muted line-through' : 'text-ink'}`}>{rupees(order.total_amount)}</span>
          {/* Money that came in through Razorpay: no need to wait for a WhatsApp screenshot. */}
          {paidOnline && <span className="block whitespace-nowrap text-[0.8125rem] font-semibold text-leaf">Paid online</span>}
        </p>

        {/* On a narrow page the status sits beside the order code; on a wide one it has its own column. */}
        <div className="col-start-3 row-start-1 @4xl:col-start-auto @4xl:row-start-auto">
          <StatusSelect order={order} onChanged={onChanged} />
        </div>

        <div className="col-span-3 flex items-center justify-end gap-0.5 @4xl:col-span-1">
          <ChatButton order={order} compact />
          <CopyButton
            iconOnly
            className="icon-btn size-10"
            text={() => addressText(order)}
            ariaLabel={`Copy the address of order ${order.order_code}`}
          />
          {!cancelled && (
            <button type="button" className="icon-btn size-10" onClick={onEdit} aria-label={`Edit order ${order.order_code}`} title="Edit order">
              <Pencil size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="icon-btn size-10"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={`${expanded ? 'Hide' : 'Show'} details of order ${order.order_code}`}
            title={expanded ? 'Hide details' : 'Show details'}
          >
            <ChevronDown size={18} aria-hidden="true" className={`transition-transform duration-200 ease-out ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {expanded && (
        <div id={detailsId} className="grid grid-cols-1 gap-x-10 gap-y-5 border-t border-rule bg-paper px-4 py-4 @3xl:grid-cols-2 @4xl:pl-12">
          <div className="min-w-0">
            <p className="text-[0.8125rem] font-semibold text-muted">Deliver to</p>
            <address className="mt-1 whitespace-pre-line not-italic text-ink">{addressText(order)}</address>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton text={() => addressText(order)} label="Copy address" />
              <CopyButton text={() => orderText(order)} label="Copy full order" />
            </div>
            {order.notes && (
              <p className="mt-3 text-sm text-ink-2">
                <span className="font-semibold">Note:</span> {order.notes}
              </p>
            )}
            {order.tracking_id && (
              <p className="tabular mt-2 text-sm font-semibold text-field">DTDC tracking ID {order.tracking_id}</p>
            )}

            {paidOnline && (
              <div className="mt-4 rounded-field bg-mint p-3 text-sm" data-payment="paid">
                <p className="flex items-center gap-1.5 font-semibold text-field">
                  <BadgeCheck size={16} className="shrink-0 text-leaf" aria-hidden="true" />
                  <span>
                    Paid online: <span className="tabular">{rupees(payment.amount)}</span>
                    {payment.method ? ` by ${paidBy(payment.method)}` : ''}
                  </span>
                </p>
                <p className="tabular mt-1 text-ink-2">{istDateTime(payment.paid_at)}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
                  <span>
                    Razorpay payment <span className="tabular select-all font-semibold text-ink">{payment.payment_id}</span>
                  </span>
                  <CopyButton text={payment.payment_id} label="Copy" className="link-quiet inline-flex min-h-8 items-center gap-1.5" />
                </p>
                {payment.paid_count > 1 && (
                  <p className="mt-2 font-semibold text-warn">
                    The customer paid {payment.paid_count} times. Refund the extra payment in your Razorpay dashboard.
                  </p>
                )}
                {payment.paid_count === 1 && payment.amount !== order.total_amount && !cancelled && (
                  <p className="mt-2 font-semibold text-warn">
                    The order total is now <span className="tabular">{rupees(order.total_amount)}</span>. Settle the difference with the customer.
                  </p>
                )}
                {cancelled && <p className="mt-2 font-semibold text-warn">This order is cancelled. Refund this payment in your Razorpay dashboard.</p>}
              </div>
            )}
            {payment.status === 'started' && !cancelled && order.status === 'Pending' && (
              <p className="mt-4 rounded-field bg-warn-soft p-3 text-sm text-warn" data-payment="started">
                The customer opened online payment and has not paid yet. A WhatsApp message may help them finish.
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[0.8125rem] font-semibold text-muted">Plants</p>
            <ul className="mt-1 divide-y divide-rule">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-baseline justify-between gap-4 py-1.5">
                  <span className="min-w-0 truncate text-ink">{item.product_name}</span>
                  <span className="tabular shrink-0 text-sm text-ink-2">
                    {item.quantity} × {rupees(item.unit_price)} = <span className="font-semibold text-ink">{rupees(item.line_total)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <dl className="tabular mt-2 space-y-1 border-t border-rule pt-2 text-sm">
              {order.savings > 0 && (
                <div className="flex justify-between text-muted">
                  <dt>Retail MRP</dt>
                  <dd className="mrp">{rupees(order.total_retail)}</dd>
                </div>
              )}
              <div className="flex justify-between font-semibold text-ink">
                <dt>Total</dt>
                <dd>{rupees(order.total_amount)}</dd>
              </div>
            </dl>
            {order.gift_note && (
              <p className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-accent-deep">
                <Gift size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>Free gift: {order.gift_note}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

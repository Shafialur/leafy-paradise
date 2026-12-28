import { useState } from 'react';
import { Mail, RefreshCw } from 'lucide-react';
import WhatsAppIcon from '../../components/WhatsAppIcon';
import useApi from '../../hooks/useApi';
import useTitle from '../../hooks/useTitle';
import { formatDate, plural } from '../../lib/format';
import { istDay, istTime, shiftDay } from '../../lib/orderText';
import { site, whatsappTo } from '../../lib/site';
import { EmptyRow, ErrorRow, PageHeader, TableSkeleton } from './ui';

const inWords = new Intl.ListFormat('en-IN', { style: 'long', type: 'conjunction' });

/** "Peace Lily and ZZ Plant", or "Peace Lily, ZZ Plant and 3 more" when only some of the names are known. */
function named(names, count = names.length) {
  return inWords.format(count > names.length ? [...names, `${count - names.length} more`] : names);
}

const dayName = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

/** "Today, 3:42 pm", "Yesterday, 11:05 am" or "Wed, 23 Dec, 6:10 pm". */
function when(value) {
  const day = istDay(value);
  const today = istDay();
  const name = day === today ? 'Today' : day === shiftDay(today, -1) ? 'Yesterday' : dayName.format(new Date(value));
  return `${name}, ${istTime(value)}`;
}

/** "45 sec", "2 min 10 sec", "1 hr 5 min". */
function duration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total} sec`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return total % 60 ? `${minutes} min ${total % 60} sec` : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} hr ${minutes % 60} min` : `${hours} hr`;
}

const SOURCE_NAMES = { Direct: 'Direct link' };
const PAGE_NAMES = { '/': 'Home page', '/plants': 'All plants', '/wishlist': 'Wishlist', '/checkout': 'Checkout', '/orders': 'My orders' };

function pageName(path) {
  if (PAGE_NAMES[path]) return PAGE_NAMES[path];
  // /plant/rama-tulsi-holy-basil reads better as "Plant: rama tulsi holy basil".
  const plant = path.match(/^\/plant\/([^/]+)/);
  if (plant) return `Plant: ${plant[1].replace(/-/g, ' ')}`;
  const category = path.match(/^\/category\/(.+)/);
  if (category) return `Category: ${category[1].replace(/[-/]/g, ' ')}`;
  return path;
}

export default function Visitors() {
  useTitle('Visitors, admin');
  const stats = useApi('/admin/visitors');
  const data = stats.data;

  return (
    <>
      <PageHeader title="Visitors" description="Who opened the shop, and how long they stayed">
        <button type="button" className="btn btn-sm btn-quiet" onClick={stats.retry} disabled={stats.loading} aria-busy={stats.loading}>
          <RefreshCw size={16} aria-hidden="true" className={stats.loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </PageHeader>

      {stats.error ? (
        <section className="card mt-5">
          <ErrorRow message={stats.error.message} onRetry={stats.retry} />
        </section>
      ) : !data ? (
        <section className="card mt-5" aria-busy="true" aria-label="Loading visitors">
          <TableSkeleton rows={5} />
        </section>
      ) : !data.counting_since ? (
        <section className="card mt-5">
          <EmptyRow title="No visits counted yet">
            Counting begins with the next customer who opens the shop. Your own visits from this phone or computer are left out.
          </EmptyRow>
        </section>
      ) : (
        <Report data={data} />
      )}
    </>
  );
}

function Report({ data }) {
  const onSite = data.on_site_now;
  const here = data.on_site_names || [];

  return (
    <>
      <p className="mt-4 text-[0.9375rem] text-ink-2" data-on-site={onSite}>
        {onSite > 0 ? (
          <>
            <strong className="tabular font-semibold text-leaf">{onSite}</strong> {onSite === 1 ? 'person is' : 'people are'} on the shop
            right now
            {here.length > 0 && (
              <>
                {here.length >= onSite ? ': ' : ', including '}
                <strong className="font-semibold text-ink">{named(here)}</strong>
              </>
            )}
            .
          </>
        ) : (
          'Nobody is on the shop right now.'
        )}{' '}
        <span className="text-muted">Counting since {formatDate(data.counting_since)}.</span>
      </p>

      <section className="mt-4" aria-label="Visitors by period">
        <dl className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
          {data.periods.map((period) => (
            <div key={period.key} className="card p-4" data-period={period.key}>
              <dt className="text-sm text-muted">{period.label}</dt>
              <dd className="mt-1.5">
                <span className="flex items-baseline gap-1.5">
                  <span className="tabular text-2xl font-semibold leading-none text-ink" data-value="visitors">
                    {period.visitors}
                  </span>
                  <span className="text-sm text-muted">{period.visitors === 1 ? 'visitor' : 'visitors'}</span>
                </span>
                <ul className="mt-2.5 space-y-1 text-sm text-ink-2">
                  <li data-value="visits">{plural(period.visits, 'visit')}</li>
                  <li data-value="time">{period.visits > 0 ? `${duration(period.avg_seconds)} per visit` : 'No time yet'}</li>
                  <li data-value="orders">{plural(period.orders, 'order')}</li>
                </ul>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-muted">
          A visitor is one phone or computer. A visit is one sitting: the same visitor coming back later starts a new visit.
        </p>
      </section>

      <Customers rows={data.customers || []} ready={data.names_ready !== false} />

      <DayChart days={data.daily} />

      <div className="mt-5 grid grid-cols-1 gap-3 @4xl:grid-cols-3">
        <Breakdown
          title="Where they came from"
          rows={data.sources.map((row) => ({ name: SOURCE_NAMES[row.source] || row.source, visits: row.visits }))}
          note={`Direct link means WhatsApp, a saved link or the address typed in. To see WhatsApp on its own, share ${window.location.host}/?from=whatsapp`}
        />
        <Breakdown title="Phone or computer" rows={data.devices.map((row) => ({ name: row.device, visits: row.visits }))} />
        <Breakdown title="First page they opened" rows={data.landings.map((row) => ({ name: pageName(row.path), visits: row.visits }))} />
      </div>

      <section className="mt-5" aria-labelledby="latest-title">
        <h2 id="latest-title" className="font-sans text-lg font-semibold text-ink">
          Latest visits
        </h2>
        <ul className="card mt-3 divide-y divide-rule">
          {data.recent.map((visit, i) => (
            <li key={`${visit.started_at}-${i}`} className="flex items-start justify-between gap-4 px-4 py-2.5" data-visit>
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {when(visit.started_at)}
                </p>
                <p className="truncate text-sm text-muted">
                  <span className={visit.customer ? 'font-semibold text-ink-2' : ''}>{visit.customer || 'Guest'}</span>
                  {', '}
                  {[
                    SOURCE_NAMES[visit.source] || visit.source,
                    visit.device,
                    plural(visit.pages, 'page'),
                    visit.returning ? 'came back' : 'first visit',
                  ].join(', ')}
                </p>
              </div>
              <p className="tabular shrink-0 text-[0.9375rem] font-semibold text-ink-2">{duration(visit.seconds)}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted">
          Your own visits are not counted on a phone or computer where you have signed in as admin. To test the counter, open the
          shop on another phone or in a private window.
        </p>
      </section>
    </>
  );
}

const CUSTOMERS_SHOWN = 8;

/**
 * Customers who browsed while signed in: the only visitors a shop can name.
 * Each row has what is needed to follow up: how to reach them, whether they
 * have ordered, and what is waiting in their cart and wishlist.
 */
function Customers({ rows, ready }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, CUSTOMERS_SHOWN);

  return (
    <section className="mt-5" aria-labelledby="customers-title" data-customers>
      <h2 id="customers-title" className="font-sans text-lg font-semibold text-ink">
        Signed-in customers
      </h2>
      <p className="text-sm text-muted">
        Last 30 days, latest first. A name shows only when the customer was signed in while browsing; everyone else is a guest.
      </p>

      {rows.length === 0 ? (
        <div className="card mt-3">
          <EmptyRow title={ready ? 'No signed-in customer has visited yet' : 'Names are not switched on yet'}>
            {ready
              ? 'Everyone so far browsed as a guest. A website cannot see a guest’s name: it appears here once they sign in.'
              : 'The database needs its update first: run npm run init-db in the Backend folder.'}
          </EmptyRow>
        </div>
      ) : (
        <ul className="card mt-3 divide-y divide-rule">
          {shown.map((customer) => (
            <CustomerRow key={customer.id} customer={customer} />
          ))}
        </ul>
      )}

      {rows.length > CUSTOMERS_SHOWN && (
        <button type="button" className="btn btn-sm btn-quiet mt-3" onClick={() => setAll((open) => !open)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all ${rows.length} customers`}
        </button>
      )}
    </section>
  );
}

function CustomerRow({ customer }) {
  const first = customer.name.split(' ')[0];
  const cart = customer.cart_count > 0 ? named(customer.cart, customer.cart_count) : '';
  const saved = customer.saved_count > 0 ? named(customer.saved, customer.saved_count) : '';
  const hello = `Hi ${first}, this is ${site.ownerFirst} from ${site.name}.`;
  const message = cart ? `${hello} Your cart still has ${cart}. Shall I help you finish the order?` : `${hello} Can I help you choose a plant?`;

  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3" data-customer={customer.id}>
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-ink">{customer.name}</span>
          {customer.orders > 0 ? (
            <span className="text-sm text-muted">{plural(customer.orders, 'order')}</span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-blossom px-2.5 py-1 text-sm font-semibold leading-none text-accent-deep">
              No order yet
            </span>
          )}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-ink-2">
          {customer.phone ? (
            <a className="link-quiet tabular" href={`tel:${customer.phone.replace(/[^\d+]/g, '')}`}>
              {customer.phone}
            </a>
          ) : (
            <span className="text-muted">No phone number yet</span>
          )}
          <span className="min-w-0 break-all">{customer.email}</span>
        </p>
        {cart && (
          <p className="mt-1 text-sm text-ink-2">
            <span className="font-semibold">In cart:</span> {cart}
          </p>
        )}
        {saved && (
          <p className="mt-1 text-sm text-ink-2">
            <span className="font-semibold">Saved:</span> {saved}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <p className="text-sm">
          <span className="block font-semibold text-ink-2">{when(customer.last_seen_at)}</span>
          <span className="block text-muted">
            {plural(customer.visits, 'visit')}, {duration(customer.seconds)} in all
          </span>
        </p>
        {customer.phone ? (
          <a
            className="btn btn-sm btn-soft"
            href={whatsappTo(customer.phone, message)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Message ${customer.name} on WhatsApp`}
          >
            <WhatsAppIcon size={16} />
            Message
          </a>
        ) : (
          <a
            className="btn btn-sm btn-quiet"
            href={`mailto:${customer.email}?subject=${encodeURIComponent(site.name)}&body=${encodeURIComponent(message)}`}
            aria-label={`Email ${customer.name}`}
          >
            <Mail size={16} aria-hidden="true" />
            Email
          </a>
        )}
      </div>
    </li>
  );
}

/** The top of the scale: a round, even number at or above the busiest day. */
function scaleTop(max) {
  if (max <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 3, 4, 5, 6, 8, 10].find((m) => m * power >= max && (m * power) % 2 === 0);
  return step * power;
}

/**
 * Visitors per day as columns. One series, so one colour; the numbers are read
 * from the scale on the left and from the line under the chart, which follows
 * the day being pointed at, focused or tapped.
 */
function DayChart({ days }) {
  const [active, setActive] = useState(days.length - 1);
  const top = scaleTop(Math.max(...days.map((d) => d.visitors)));
  const day = days[Math.min(active, days.length - 1)];
  const label = (d) => dayName.format(new Date(`${d.day}T12:00:00+05:30`));
  const summary = (d) =>
    d.visits > 0
      ? `${plural(d.visitors, 'visitor')}, ${plural(d.visits, 'visit')}, ${duration(d.avg_seconds)} per visit`
      : 'no visitors';

  return (
    <figure className="card mt-5 p-4" aria-labelledby="days-title" data-day-chart>
      <figcaption id="days-title" className="font-sans text-lg font-semibold text-ink">
        Visitors, last {days.length} days
      </figcaption>

      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="tabular relative h-36 w-6 text-right text-xs text-muted" aria-hidden="true">
          <span className="absolute right-0 top-0 -translate-y-1/2">{top}</span>
          <span className="absolute right-0 top-1/2 -translate-y-1/2">{top / 2}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>

        <div className="relative h-36">
          <span className="absolute inset-x-0 top-0 border-t border-rule" aria-hidden="true" />
          <span className="absolute inset-x-0 top-1/2 border-t border-rule" aria-hidden="true" />
          <span className="absolute inset-x-0 bottom-0 border-t border-edge" aria-hidden="true" />
          <ol className="absolute inset-0 flex items-end">
            {days.map((d, i) => (
              <li key={d.day} className="h-full min-w-0 flex-1">
                <button
                  type="button"
                  className="flex h-full w-full items-end justify-center rounded-sm px-px"
                  aria-label={`${label(d)}: ${summary(d)}`}
                  aria-pressed={i === active}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                >
                  {d.visitors > 0 && (
                    <span
                      className={`block w-full max-w-6 rounded-t-sm ${i === active ? 'bg-leaf-deep' : 'bg-leaf'}`}
                      style={{ height: `${Math.max(2, (d.visitors / top) * 100)}%` }}
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>

        <span />
        <ol className="tabular mt-1.5 flex text-xs text-muted" aria-hidden="true">
          {days.map((d, i) => (
            <li key={d.day} className={`min-w-0 flex-1 text-center ${i === active ? 'font-semibold text-ink' : ''}`}>
              {Number(d.day.slice(8))}
            </li>
          ))}
        </ol>
      </div>

      <p className="mt-3 text-[0.9375rem] text-ink-2" data-day-readout>
        <span className="font-semibold text-ink">{label(day)}:</span> {summary(day)}
      </p>
    </figure>
  );
}

/** A short ranked list: name, share of visits as a thin bar, and the count. */
function Breakdown({ title, rows, note }) {
  const total = rows.reduce((sum, row) => sum + row.visits, 0);

  return (
    <section className="card p-4" aria-label={title}>
      <h2 className="font-sans text-[0.9375rem] font-semibold text-ink">{title}</h2>
      <p className="text-sm text-muted">Last 30 days</p>
      <ul className="mt-3 space-y-3">
        {rows.map((row) => (
          <li key={row.name}>
            <p className="flex items-baseline justify-between gap-3 text-[0.9375rem]">
              <span className="min-w-0 truncate text-ink">{row.name}</span>
              <span className="tabular shrink-0 text-ink-2">{plural(row.visits, 'visit')}</span>
            </p>
            <span className="mt-1.5 block h-1.5 rounded-r-sm bg-paper-2" aria-hidden="true">
              <span className="block h-full rounded-r-sm bg-leaf" style={{ width: `${total ? Math.max(2, (row.visits / total) * 100) : 0}%` }} />
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-3 text-sm text-muted">{note}</p>}
    </section>
  );
}

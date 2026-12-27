import { Gift } from 'lucide-react';
import PlantImage from './PlantImage';
import { rupees } from '../lib/format';

/** Line items and totals of a placed order (confirmation page, my orders). */
export default function OrderSummary({ order, showAddress = true }) {
  return (
    <div>
      <ul className="divide-y divide-rule">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-3 first:pt-0">
            <PlantImage src={item.image_url} alt="" widths={[120]} sizes="56px" className="size-14 shrink-0 rounded-inner" />
            <p className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-ink">{item.product_name}</span>
              <span className="tabular block text-sm text-muted">
                {item.quantity} × {rupees(item.unit_price)}
              </span>
            </p>
            <p className="tabular shrink-0 font-semibold text-ink">{rupees(item.line_total)}</p>
          </li>
        ))}
      </ul>

      <dl className="mt-4 space-y-2 border-t border-rule pt-4">
        {order.savings > 0 && (
          <>
            <div className="flex justify-between text-sm text-muted">
              <dt>Retail MRP</dt>
              <dd className="mrp">{rupees(order.total_retail)}</dd>
            </div>
            <div className="flex justify-between text-sm font-semibold text-accent-deep">
              <dt>You save</dt>
              <dd className="tabular">{rupees(order.savings)}</dd>
            </div>
          </>
        )}
        <div className="flex items-baseline justify-between">
          <dt className="font-semibold text-ink">Total</dt>
          <dd className="price text-2xl">{rupees(order.total_amount)}</dd>
        </div>
      </dl>

      {order.gift_note && (
        <p className="mt-4 flex items-start gap-2.5 rounded-field bg-blossom p-3 text-sm font-semibold text-accent-deep">
          <Gift size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>Free gift: {order.gift_note}</span>
        </p>
      )}

      {showAddress && (
        <address className="mt-4 border-t border-rule pt-4 not-italic text-ink-2">
          <span className="block font-semibold text-ink">{order.customer_name}</span>
          <span className="tabular block">{order.phone}</span>
          <span className="block">
            {order.address}, {order.city} {order.pincode}
          </span>
          {order.notes && <span className="mt-2 block text-sm text-muted">Note: {order.notes}</span>}
        </address>
      )}
    </div>
  );
}

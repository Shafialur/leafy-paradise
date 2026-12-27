import { Gift } from 'lucide-react';

/**
 * How close this cart is to a free gift. `offer` comes with the cart from the
 * API: the offers this cart has reached, and the next one with how many plants remain.
 */
export default function OfferProgress({ offer, className = '' }) {
  if (!offer || (offer.unlocked.length === 0 && !offer.next)) return null;
  const { unlocked, next, plant_count: count } = offer;

  return (
    <div className={`rounded-field bg-blossom p-4 text-sm ${className}`} aria-live="polite">
      {unlocked.map((o) => (
        <p key={o.id} className="flex items-start gap-2.5 font-semibold text-accent-deep">
          <Gift size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>With this order: {o.gift_label}</span>
        </p>
      ))}

      {next && (
        <div className={unlocked.length ? 'mt-3' : ''}>
          <p className="flex items-start gap-2.5 text-ink">
            <Gift size={18} className="mt-0.5 shrink-0 text-accent-deep" aria-hidden="true" />
            <span>
              Add <strong className="tabular font-semibold">{next.remaining} more</strong>{' '}
              {next.remaining === 1 ? 'plant' : 'plants'} to get {next.gift_label}
            </span>
          </p>
          {/* The bar fills by scaling, so it animates without touching layout. */}
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <div
              className="h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${Math.min(1, count / next.min_plants)})` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

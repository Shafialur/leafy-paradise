import { Link } from 'react-router';
import { LoaderCircle, Plus, Sprout } from 'lucide-react';
import PlantImage from './PlantImage';
import { useCart } from '../context/CartContext';
import { rupees } from '../lib/format';

/**
 * Shown while a cart is under the shop's smallest order. It never says "no":
 * it says how little is left, why a fuller parcel is the better buy, and puts
 * the plants that finish the order one tap away. `minimum` comes with the cart
 * from the API; once the cart is past the amount this draws nothing.
 * `onNavigate` lets the cart drawer close itself when a plant's name is pressed.
 */
export default function MinimumNudge({ minimum, className = '', onNavigate }) {
  const { add, isBusy } = useCart();
  if (!minimum || minimum.reached) return null;

  const { amount, remaining, suggestions } = minimum;
  const inOneAdd = suggestions.some((plant) => plant.closes_gap);

  return (
    <section className={`rounded-field bg-mint p-4 ${className}`} aria-label="Almost ready to order" data-minimum-nudge>
      <p className="flex items-start gap-2.5 font-semibold text-field" aria-live="polite">
        <Sprout size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
        <span>
          Just <span className="tabular">{rupees(remaining)}</span> more and this order is ready to go
        </span>
      </p>

      {/* The bar fills by scaling, so it animates without touching layout. */}
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
        <div
          className="h-full origin-left rounded-full bg-leaf transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${Math.min(1, (amount - remaining) / amount)})` }}
        />
      </div>

      <p className="mt-3 text-sm text-ink-2">
        Our parcels start at <span className="tabular">{rupees(amount)}</span>, so your plants travel together in one safely packed box.
        {suggestions.length > 0 && (inOneAdd ? ' One of these gets you there:' : ' These sit well beside them:')}
      </p>

      {suggestions.length > 0 && (
        <ul className="mt-2 divide-y divide-leaf/15">
          {suggestions.map((plant) => {
            const busy = isBusy(plant.id);
            return (
              <li key={plant.id} className="flex items-center gap-3 py-2.5 last:pb-0">
                <PlantImage src={plant.image_url} alt="" widths={[120]} sizes="48px" className="size-12 shrink-0 rounded-lg" />
                <p className="min-w-0 flex-1 leading-snug">
                  <Link to={`/plant/${plant.slug}`} onClick={onNavigate} className="block truncate font-semibold text-ink hover:text-leaf">
                    {plant.name}
                  </Link>
                  <span className="tabular block text-sm">
                    <span className="price">{rupees(plant.selling_price)}</span>
                    {plant.discount_percent > 0 && (
                      <span className="mrp ml-2">
                        <span className="visually-hidden">Retail MRP </span>
                        {rupees(plant.retail_price)}
                      </span>
                    )}
                  </span>
                </p>
                <button
                  type="button"
                  className="btn btn-sm shrink-0 bg-surface text-field enabled:hover:bg-leaf enabled:hover:text-leaf-ink"
                  disabled={busy}
                  aria-busy={busy}
                  aria-label={`Add ${plant.name} to this order`}
                  onClick={() => add(plant)}
                >
                  {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  Add
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

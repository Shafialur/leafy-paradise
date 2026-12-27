import { Link } from 'react-router';
import { Droplets, Heart, LoaderCircle, ShoppingBag, Sun } from 'lucide-react';
import Tilt from './Tilt';
import PlantImage from './PlantImage';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { rupees } from '../lib/format';
import { sunShort, waterShort } from '../lib/care';

export default function ProductCard({ product, priority = false, glow = 'leaf' }) {
  const { add, isBusy } = useCart();
  const { has, toggle } = useWishlist();
  const saved = has(product.id);
  const busy = isBusy(product.id);
  const soldOut = !product.in_stock;
  const care = product.care || {};
  const sun = sunShort(care.sunlight);
  const water = waterShort(care.water);

  return (
    <Tilt glow={glow}>
      <article className="card relative flex h-full flex-col p-2 shadow-soft">
        <Link to={`/plant/${product.slug}`} className="block rounded-inner" tabIndex={-1} aria-hidden="true">
          <PlantImage
            src={product.image_url}
            alt=""
            priority={priority}
            className="aspect-4/5 rounded-inner"
          />
        </Link>

        {product.discount_percent > 0 && (
          <span className="pill-off absolute left-4 top-4">{product.discount_percent}% off</span>
        )}

        <button
          type="button"
          onClick={() => toggle(product)}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`icon-btn absolute right-4 top-4 bg-surface shadow-soft ${saved ? 'text-accent' : 'text-ink-2'}`}
        >
          <Heart size={20} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
        </button>

        <div className="flex flex-1 flex-col gap-3 px-2 pb-2 pt-4">
          <div className="min-w-0">
            <h3 className="text-xl leading-tight">
              <Link to={`/plant/${product.slug}`} className="rounded-sm hover:text-leaf">
                {product.name}
              </Link>
            </h3>
            {product.botanical_name && (
              <p className="mt-1 truncate text-sm italic text-muted">{product.botanical_name}</p>
            )}
          </div>

          {(sun || water) && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              {sun && (
                <li className="inline-flex items-center gap-1.5" title={care.sunlight}>
                  <Sun size={16} className="shrink-0 text-leaf" aria-hidden="true" />
                  <span className="visually-hidden">Sunlight: </span>
                  {sun}
                </li>
              )}
              {water && (
                <li className="inline-flex items-center gap-1.5" title={care.water}>
                  <Droplets size={16} className="shrink-0 text-leaf" aria-hidden="true" />
                  <span className="visually-hidden">Water: </span>
                  {water}
                </li>
              )}
            </ul>
          )}

          {product.in_stock && product.stock_qty <= 5 && (
            <p className="tabular text-sm font-semibold text-accent-deep">Only {product.stock_qty} left</p>
          )}

          <div className="mt-auto flex items-end justify-between gap-2 pt-1">
            <p className="flex flex-col leading-tight">
              {product.discount_percent > 0 && (
                <span className="mrp text-sm">
                  <span className="visually-hidden">Retail MRP </span>
                  {rupees(product.retail_price)}
                </span>
              )}
              <span className="price text-xl">
                <span className="visually-hidden">Our price </span>
                {rupees(product.selling_price)}
              </span>
            </p>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={soldOut || busy}
              aria-busy={busy}
              aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name} to cart`}
              onClick={() => add(product)}
            >
              {busy ? (
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <ShoppingBag size={16} aria-hidden="true" />
              )}
              {soldOut ? 'Sold out' : 'Add'}
            </button>
          </div>
        </div>
      </article>
    </Tilt>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card flex flex-col p-2" aria-hidden="true">
      <div className="skeleton aspect-4/5" />
      <div className="flex flex-col gap-3 px-2 pb-2 pt-4">
        <div className="skeleton h-6 w-3/4" />
        <div className="skeleton h-4 w-1/2" />
        <div className="skeleton h-4 w-2/3" />
        <div className="flex items-end justify-between pt-1">
          <div className="skeleton h-7 w-20" />
          <div className="skeleton h-10 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

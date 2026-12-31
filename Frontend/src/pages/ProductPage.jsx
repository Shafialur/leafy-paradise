import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CircleAlert, Droplets, Gauge, Gift, Heart, HeartCrack, LoaderCircle, Minus, Plus, PackageCheck, PackageX, ShoppingBag, Sun, Truck, X, ZoomIn } from 'lucide-react';
import useApi from '../hooks/useApi';
import useDialog from '../hooks/useDialog';
import useTitle from '../hooks/useTitle';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useOffers } from '../context/OffersContext';
import PageNav from '../components/PageNav';
import ProductGrid from '../components/ProductGrid';
import WhatsAppIcon from '../components/WhatsAppIcon';
import { ErrorState } from '../components/StateBlocks';
import NotFound from './NotFound';
import { rupees } from '../lib/format';
import { sized, srcSet } from '../lib/image';
import { policy, site, soldOutAsk, whatsappLink } from '../lib/site';

const LEVELS = { Easy: 1, Moderate: 2, Expert: 3 };
const LEVEL_NOTES = {
  Easy: 'Forgiving. A good first plant.',
  Moderate: 'Needs a steady routine.',
  Expert: 'For practised hands.',
};

export default function ProductPage() {
  const { slug } = useParams();
  const { data, loading, error, retry } = useApi(`/products/${slug}`);
  const plant = data?.product;
  useTitle(plant?.name || 'Plant');

  if (error?.status === 404) return <NotFound />;
  if (error) {
    return (
      <div className="shell py-16">
        <ErrorState message={error.message} onRetry={retry} />
      </div>
    );
  }
  if (loading || !plant) return <ProductSkeleton />;

  return <ProductView key={plant.id} plant={plant} />;
}

function ProductView({ plant }) {
  const { add, isBusy } = useCart();
  const { has, toggle } = useWishlist();
  const { primary: offer, checkout: rules } = useOffers();
  const [quantity, setQuantity] = useState(1);
  const saved = has(plant.id);
  const busy = isBusy(plant.id);
  const soldOut = !plant.in_stock;
  const maxQty = Math.min(plant.stock_qty, 50);
  const savings = Math.round((plant.retail_price - plant.selling_price) * 100) / 100;
  const photos = [plant.image_url, ...plant.gallery_urls.filter((url) => url !== plant.image_url)].filter(Boolean);
  const [photo, setPhoto] = useState(photos[0] || null);

  const enquiry = whatsappLink(
    `Hi ${site.name}, I would like to know more about ${plant.name} (${rupees(plant.selling_price)}).\n${window.location.href}`
  );

  const crumbs = [{ label: 'Home', to: '/' }, { label: 'Plants', to: '/plants' }];
  if (plant.category) crumbs.push({ label: plant.category.name, to: `/category/${plant.category.slug}` });
  if (plant.category && plant.subcategory) {
    crumbs.push({ label: plant.subcategory.name, to: `/category/${plant.category.slug}/${plant.subcategory.slug}` });
  }
  crumbs.push({ label: plant.name });

  const careRows = [
    { icon: Sun, label: 'Sunlight', value: plant.care.sunlight },
    { icon: Droplets, label: 'Water', value: plant.care.water },
  ].filter((row) => row.value);

  return (
    <div className="shell pb-36 pt-4 lg:pb-24 lg:pt-5">
      <PageNav crumbs={crumbs} />

      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6">
          <ZoomPhoto src={photo} alt={`${plant.name} plant`} discount={plant.discount_percent} soldOut={soldOut} />
          {photos.length > 1 && (
            <ul className="mt-3 flex gap-3" aria-label="More photos">
              {photos.map((url) => (
                <li key={url}>
                  <button
                    type="button"
                    onClick={() => setPhoto(url)}
                    aria-pressed={photo === url}
                    aria-label="Show this photo"
                    className={`block size-18 overflow-hidden rounded-inner border-2 ${photo === url ? 'border-leaf' : 'border-transparent'}`}
                  >
                    <img src={sized(url, 160)} alt="" width="72" height="72" className="size-full object-cover" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-6 xl:col-span-5 xl:col-start-8">
          <div className="lg:sticky lg:top-28">
            <h1 className="text-section">{plant.name}</h1>
            {plant.botanical_name && <p className="mt-2 text-lg italic text-muted">{plant.botanical_name}</p>}

            <div className="mt-6 flex flex-wrap items-baseline gap-x-4 gap-y-2">
              <p className="price text-4xl">
                <span className="visually-hidden">Our price </span>
                {rupees(plant.selling_price)}
              </p>
              {savings > 0 && (
                <>
                  <p className="mrp text-xl">
                    <span className="visually-hidden">Retail MRP </span>
                    {rupees(plant.retail_price)}
                  </p>
                  <span className="pill-off self-center">{plant.discount_percent}% off</span>
                </>
              )}
            </div>
            {savings > 0 && (
              <p className="mt-2 font-semibold text-accent-deep">
                You save <span className="tabular">{rupees(savings)}</span> compared to retail.
              </p>
            )}

            {offer && (
              <Link
                to="/#offer"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-blossom px-3.5 py-2 text-sm font-semibold text-accent-deep hover:underline"
              >
                <Gift size={16} aria-hidden="true" />
                {offer.title}
              </Link>
            )}

            {soldOut ? (
              <SoldOut plant={plant} saved={saved} onToggle={() => toggle(plant)} />
            ) : (
              <>
                <StockLine plant={plant} />

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-full border border-edge bg-surface">
                    <button
                      type="button"
                      className="icon-btn size-12"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                      aria-label="Reduce quantity"
                    >
                      <Minus size={18} aria-hidden="true" />
                    </button>
                    <span className="tabular w-8 text-center font-semibold" aria-live="polite" aria-label={`Quantity ${quantity}`}>
                      {quantity}
                    </span>
                    <button
                      type="button"
                      className="icon-btn size-12"
                      disabled={quantity >= maxQty}
                      onClick={() => setQuantity((n) => Math.min(maxQty, n + 1))}
                      aria-label="Increase quantity"
                    >
                      <Plus size={18} aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary order-3 w-full sm:order-2 sm:w-auto sm:min-w-44 sm:flex-1"
                    disabled={busy}
                    aria-busy={busy}
                    onClick={() => add(plant, quantity)}
                  >
                    {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
                    Add to cart
                  </button>

                  <button
                    type="button"
                    onClick={() => toggle(plant)}
                    aria-pressed={saved}
                    aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
                    className={`icon-btn order-2 ml-auto size-12 border border-edge bg-surface sm:order-3 sm:ml-0 ${saved ? 'text-accent' : 'text-ink-2'}`}
                  >
                    <Heart size={20} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <a className="btn btn-quiet mt-3 w-full" href={enquiry} target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={18} />
                  Enquire on WhatsApp
                </a>
              </>
            )}

            <ul className="mt-6 space-y-3 border-t border-rule pt-6 text-ink-2">
              <li className="flex items-start gap-3">
                <Truck size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                Dispatched by {site.courier.name} the day after you pay, with a tracking ID on WhatsApp.
              </li>
              <li className="flex items-start gap-3">
                <WhatsAppIcon size={20} className="mt-0.5 shrink-0 text-leaf" />
                {rules.online_payment
                  ? 'Order here, then pay online by UPI or card, or by QR code on WhatsApp. We dispatch once you have paid.'
                  : 'Order here, then pay by QR code on WhatsApp. We dispatch once you have paid.'}
              </li>
              {rules.min_order_amount > 0 && (
                <li className="flex items-start gap-3">
                  <PackageCheck size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                  <span>
                    Orders start at <span className="tabular">{rupees(rules.min_order_amount)}</span>. Mix any plants to get there.
                  </span>
                </li>
              )}
              <li className="flex items-start gap-3">
                <PackageX size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                {policy.returns} Ask us anything before you pay.
              </li>
            </ul>
          </div>
        </div>
      </div>

      <section className="mt-16 lg:mt-24" aria-labelledby="care-title">
        <h2 id="care-title" className="text-section">
          Care guide
        </h2>
        <dl className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {careRows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="card p-6">
              <dt className="flex items-center gap-2 font-semibold text-field">
                <Icon size={20} className="text-leaf" aria-hidden="true" />
                {label}
              </dt>
              <dd className="mt-3 text-lg text-ink">{value}</dd>
            </div>
          ))}
          <div className="card p-6">
            <dt className="flex items-center gap-2 font-semibold text-field">
              <Gauge size={20} className="text-leaf" aria-hidden="true" />
              Difficulty
            </dt>
            <dd className="mt-3">
              <span className="text-lg text-ink">{plant.care.difficulty}</span>
              <span className="mt-3 flex gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 flex-1 rounded-full ${step <= (LEVELS[plant.care.difficulty] || 1) ? 'bg-leaf' : 'bg-rule'}`}
                  />
                ))}
              </span>
              <span className="mt-3 block text-sm text-muted">{LEVEL_NOTES[plant.care.difficulty]}</span>
            </dd>
          </div>
        </dl>
      </section>

      {plant.description && (
        <section className="mt-16 lg:mt-24" aria-labelledby="about-title">
          <h2 id="about-title" className="text-section">
            About this plant
          </h2>
          <p className="mt-6 max-w-[65ch] text-lead text-ink-2">{plant.description}</p>
        </section>
      )}

      <Related plant={plant} />

      {/* Phones: the price and the buy button stay within reach while reading. */}
      <div className="fixed inset-x-0 bottom-0 z-(--z-sticky) flex items-center gap-4 border-t border-rule bg-surface px-4 py-3 lg:hidden">
        <p className="flex shrink-0 flex-col leading-tight">
          {savings > 0 && <span className="mrp text-sm">{rupees(plant.retail_price)}</span>}
          <span className="price text-xl">{rupees(plant.selling_price)}</span>
        </p>
        {soldOut ? (
          <a className="btn btn-primary min-w-0 flex-1" href={soldOutAsk(plant)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={18} />
            Ask when it’s back
          </a>
        ) : (
          <button type="button" className="btn btn-primary min-w-0 flex-1" disabled={busy} aria-busy={busy} onClick={() => add(plant, quantity)}>
            {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
            Add to cart
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Takes the place of the buy controls when none are left. It names the loss,
 * then gives three ways forward: ask on WhatsApp, keep it in the wishlist, or
 * look at plants like it.
 */
function SoldOut({ plant, saved, onToggle }) {
  let similar = '/plants';
  if (plant.category) similar = `/category/${plant.category.slug}`;
  if (plant.category && plant.subcategory) similar += `/${plant.subcategory.slug}`;

  return (
    <div className="mt-5" data-sold-out-panel>
      <div className="rounded-card bg-blossom p-5">
        <h2 className="flex items-start gap-2 text-title text-accent-deep">
          <HeartCrack size={24} className="mt-0.5 shrink-0" aria-hidden="true" />
          Sold out. You missed this one.
        </h2>
        <p className="mt-2 text-ink-2">
          Every {plant.name} we had has gone to a new home. Ask {site.ownerFirst} when the next batch arrives, or let her
          suggest one like it.
        </p>
        <a className="btn btn-primary mt-4 w-full" href={soldOutAsk(plant)} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon size={18} />
          Ask when it’s back
        </a>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className="btn btn-quiet min-w-0 flex-1" onClick={onToggle} aria-pressed={saved}>
          <Heart size={18} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
          {saved ? 'Saved to wishlist' : 'Save to wishlist'}
        </button>
        <Link className="btn btn-quiet min-w-0 flex-1" to={similar}>
          See similar plants
        </Link>
      </div>
    </div>
  );
}

function StockLine({ plant }) {
  if (plant.stock_qty <= 5) {
    return (
      <p className="mt-4 flex items-center gap-2 font-semibold text-warn">
        <CircleAlert size={18} aria-hidden="true" />
        Only {plant.stock_qty} left
      </p>
    );
  }
  return (
    <p className="mt-4 flex items-center gap-2 font-semibold text-leaf">
      <Check size={18} aria-hidden="true" />
      In stock
    </p>
  );
}

/** Hover to magnify under the pointer; click or tap to open the photo full screen. */
function ZoomPhoto({ src, alt, discount, soldOut = false }) {
  const boxRef = useRef(null);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  const [lightbox, setLightbox] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  function onPointerMove(event) {
    if (event.pointerType !== 'mouse' || !boxRef.current) return;
    const box = boxRef.current.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    setOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
    setZoomed(true);
  }

  return (
    <>
      <div className="relative">
        <button
          ref={boxRef}
          type="button"
          onClick={() => setLightbox(true)}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setZoomed(false)}
          disabled={!src || failed}
          aria-label="Open the photo full screen"
          className="relative block aspect-5/6 w-full cursor-zoom-in overflow-hidden rounded-card bg-paper-2"
        >
          {src && !failed ? (
            <img
              src={sized(src, 1080)}
              srcSet={srcSet(src, [640, 828, 1080, 1440])}
              sizes="(min-width: 64rem) 46vw, 100vw"
              alt={alt}
              width="1080"
              height="1296"
              fetchPriority="high"
              onError={() => setFailed(true)}
              style={{ transformOrigin: origin }}
              className={`absolute inset-0 size-full object-cover transition-transform duration-200 ease-out ${zoomed ? 'scale-200' : 'scale-100'} ${soldOut ? 'grayscale-70' : ''}`}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-muted">Photo coming soon</span>
          )}
        </button>
        {soldOut ? (
          <span className="sold-tag pointer-events-none absolute left-4 top-4">Sold out</span>
        ) : (
          discount > 0 && <span className="pill-off pointer-events-none absolute left-4 top-4 text-sm">{discount}% off</span>
        )}
        {src && !failed && (
          <span className="pointer-events-none absolute bottom-4 right-4 grid size-11 place-items-center rounded-full bg-surface text-ink-2 shadow-soft">
            <ZoomIn size={20} aria-hidden="true" />
          </span>
        )}
      </div>
      <Lightbox open={lightbox} onClose={() => setLightbox(false)} src={src} alt={alt} />
    </>
  );
}

function Lightbox({ open, onClose, src, alt }) {
  const ref = useDialog(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.18 } }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-(--z-modal) grid place-items-center bg-ink/95 p-4"
          onClick={onClose}
        >
          <img src={sized(src, 1600)} alt={alt} className="max-h-full max-w-full rounded-inner object-contain" />
          <button
            type="button"
            className="icon-btn absolute right-4 top-4 bg-surface"
            onClick={onClose}
            aria-label="Close photo"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Related({ plant }) {
  const params = plant.subcategory
    ? { subcategory: plant.subcategory.slug, limit: 5 }
    : { category: plant.category?.slug, limit: 5 };
  const { data, loading } = useApi(plant.category ? '/products' : null, params);
  const others = (data?.products || []).filter((p) => p.id !== plant.id).slice(0, 4);
  if (!loading && others.length === 0) return null;

  const groupName = plant.subcategory?.name || plant.category?.name;
  const groupHref = plant.subcategory
    ? `/category/${plant.category.slug}/${plant.subcategory.slug}`
    : `/category/${plant.category?.slug}`;

  return (
    <section className="mt-16 lg:mt-24" aria-labelledby="related-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="related-title" className="text-section">
          More from {groupName}
        </h2>
        <Link to={groupHref} className="link-quiet">
          See them all
        </Link>
      </div>
      <div className="mt-8">
        <ProductGrid products={others} loading={loading} skeletons={4} />
      </div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <div className="shell pb-24 pt-4 lg:pt-5" aria-busy="true" aria-label="Loading plant">
      <div className="skeleton h-8 w-64" />
      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="skeleton aspect-5/6 rounded-card lg:col-span-6" />
        <div className="space-y-5 lg:col-span-6 xl:col-span-5 xl:col-start-8">
          <div className="skeleton h-12 w-4/5" />
          <div className="skeleton h-6 w-1/2" />
          <div className="skeleton h-10 w-2/3" />
          <div className="skeleton h-12 w-full rounded-full" />
          <div className="skeleton h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

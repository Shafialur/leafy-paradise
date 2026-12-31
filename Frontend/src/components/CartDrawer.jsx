import { Link, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { Gift, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import PlantImage from './PlantImage';
import OfferProgress from './OfferProgress';
import MinimumNudge from './MinimumNudge';
import useDialog from '../hooks/useDialog';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useOffers } from '../context/OffersContext';
import { plural, rupees } from '../lib/format';

export default function CartDrawer() {
  const { cart, count, drawerOpen, closeDrawer, setQuantity, remove, isBusy } = useCart();
  const { user, openAuth, requireAuth } = useAuth();
  const { primary: runningOffer, checkout: rules } = useOffers();
  const navigate = useNavigate();
  const ref = useDialog(drawerOpen, closeDrawer);
  const { items, summary } = cart;
  // Under the shop's smallest order: the cart helps the customer finish it, and checkout waits.
  const short = Boolean(cart.minimum) && !cart.minimum.reached;

  function goTo(path) {
    closeDrawer();
    navigate(path);
  }

  function checkout() {
    closeDrawer();
    requireAuth(() => navigate('/checkout'), { reason: 'Sign in to check out.' });
  }

  return (
    <AnimatePresence>
      {drawerOpen && (
        <div className="fixed inset-0 z-(--z-modal)">
          <motion.div
            className="absolute inset-0 bg-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 0.3 }}
            onClick={closeDrawer}
            aria-hidden="true"
          />
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%', transition: { duration: 0.26, ease: [0.7, 0, 0.84, 0] } }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-paper shadow-float"
          >
            <header className="flex items-center justify-between gap-4 border-b border-rule px-5 py-4 sm:px-6">
              <h2 id="cart-title" className="text-title">
                Your cart
                {count > 0 && <span className="ml-2 font-sans text-base text-muted">{plural(count, 'plant')}</span>}
              </h2>
              <button type="button" className="icon-btn -mr-2" onClick={closeDrawer} aria-label="Close cart">
                <X size={22} aria-hidden="true" />
              </button>
            </header>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
                <ShoppingBag size={36} className="text-leaf" aria-hidden="true" />
                <h3 className="text-title">Your cart is empty</h3>
                <p className="max-w-xs text-ink-2">
                  {user ? 'Plants you add will wait here until you check out.' : 'Sign in to see plants you added earlier.'}
                </p>
                {runningOffer && (
                  <p className="flex items-center gap-2 rounded-full bg-blossom px-4 py-2 text-sm font-semibold text-accent-deep">
                    <Gift size={16} aria-hidden="true" />
                    {runningOffer.title}
                  </p>
                )}
                <div className="flex flex-wrap justify-center gap-3">
                  <button type="button" className="btn btn-primary" onClick={() => goTo('/plants')}>
                    Browse plants
                  </button>
                  {!user && (
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => {
                        closeDrawer();
                        openAuth();
                      }}
                    >
                      Sign in
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* The plants and, under them, the help for a small cart scroll together; the totals stay put. */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6">
                  <ul className="divide-y divide-rule">
                    {items.map((item) => {
                      const busy = isBusy(item.product_id);
                      return (
                        <li key={item.product_id} className={`flex gap-4 py-5 ${busy ? 'opacity-60' : ''} transition-opacity duration-200`}>
                          <Link to={`/plant/${item.slug}`} onClick={closeDrawer} className="shrink-0 rounded-inner" tabIndex={-1} aria-hidden="true">
                            <PlantImage src={item.image_url} alt="" widths={[160, 240]} sizes="80px" className="h-25 w-20 rounded-inner" />
                          </Link>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <div className="flex items-start justify-between gap-3">
                              <Link to={`/plant/${item.slug}`} onClick={closeDrawer} className="font-display text-lg leading-tight text-field hover:text-leaf">
                                {item.name}
                              </Link>
                              <p className="price shrink-0">{rupees(item.line_total)}</p>
                            </div>
                            <p className="tabular mt-1 text-sm text-muted">
                              {rupees(item.selling_price)} each
                              {item.discount_percent > 0 && <span className="mrp ml-2">{rupees(item.retail_price)}</span>}
                            </p>
                            {item.problem && <p className="mt-1 text-sm font-semibold text-error">{item.problem}</p>}

                            <div className="mt-auto flex items-center justify-between pt-3">
                              <div className="inline-flex items-center rounded-full border border-rule bg-surface">
                                <button
                                  type="button"
                                  className="icon-btn size-10"
                                  disabled={busy || item.quantity <= 1}
                                  onClick={() => setQuantity(item.product_id, item.quantity - 1)}
                                  aria-label={`Reduce quantity of ${item.name}`}
                                >
                                  <Minus size={16} aria-hidden="true" />
                                </button>
                                <span className="tabular w-8 text-center font-semibold" aria-live="polite" aria-label={`Quantity ${item.quantity}`}>
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  className="icon-btn size-10"
                                  disabled={busy || item.quantity >= item.stock_qty}
                                  onClick={() => setQuantity(item.product_id, item.quantity + 1)}
                                  aria-label={`Increase quantity of ${item.name}`}
                                >
                                  <Plus size={16} aria-hidden="true" />
                                </button>
                              </div>
                              <button
                                type="button"
                                className="icon-btn text-muted"
                                disabled={busy}
                                onClick={() => remove(item.product_id)}
                                aria-label={`Remove ${item.name} from cart`}
                              >
                                <Trash2 size={18} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <MinimumNudge minimum={cart.minimum} onNavigate={closeDrawer} className="mb-4 mt-1" />
                  {/* While the cart is small the gift offer sits with the nudge, leaving the plants more room. */}
                  {short && <OfferProgress offer={cart.offer} className="mb-5" />}
                </div>

                <footer className="border-t border-rule bg-surface px-5 py-5 sm:px-6">
                  {!short && <OfferProgress offer={cart.offer} className="mb-4" />}
                  <dl className="space-y-2">
                    {summary.savings > 0 && (
                      <>
                        <div className="flex justify-between text-sm text-muted">
                          <dt>Retail MRP</dt>
                          <dd className="mrp">{rupees(summary.total_retail)}</dd>
                        </div>
                        <div className="flex justify-between text-sm font-semibold text-accent-deep">
                          <dt>You save</dt>
                          <dd className="tabular">{rupees(summary.savings)}</dd>
                        </div>
                      </>
                    )}
                    <div className="flex items-baseline justify-between">
                      <dt className="font-semibold text-ink">Total</dt>
                      <dd className="price text-2xl">{rupees(summary.total_amount)}</dd>
                    </div>
                  </dl>
                  {short && !summary.has_unavailable_items ? (
                    <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => goTo('/plants')}>
                      Add more plants
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary mt-4 w-full"
                      disabled={summary.has_unavailable_items}
                      onClick={checkout}
                    >
                      Checkout
                    </button>
                  )}
                  <p className="mt-3 text-center text-sm text-muted">
                    {summary.has_unavailable_items ? (
                      'Fix the highlighted plants to continue.'
                    ) : short ? (
                      <>
                        <span className="tabular">{rupees(cart.minimum.remaining)}</span> more and you can check out.
                      </>
                    ) : rules.online_payment ? (
                      'You pay after ordering: online, or by QR code on WhatsApp.'
                    ) : (
                      'You pay after ordering, by QR code on WhatsApp.'
                    )}
                  </p>
                </footer>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

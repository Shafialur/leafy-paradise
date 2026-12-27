import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown, Heart, Home, LayoutDashboard, LogOut, Menu, Package, Search, ShoppingBag, UserRound, X,
} from 'lucide-react';
import Logo from './Logo';
import SearchBar from './SearchBar';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { useWishlist } from '../context/WishlistContext';
import { initials, plural } from '../lib/format';

const PANEL_MOTION = {
  initial: { opacity: 0, y: -8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.14, ease: [0.7, 0, 0.84, 0] } },
};

export default function Navbar() {
  const { user, isAdmin, openAuth, signOut } = useAuth();
  const { count: cartCount, openDrawer } = useCart();
  const { count: wishCount } = useWishlist();
  const { categories } = useCatalog();
  const location = useLocation();
  const headerRef = useRef(null);

  const [scrolled, setScrolled] = useState(false);
  // Which panel is open: 'plants' | 'account' | 'mobile' | 'search' | null
  const [panel, setPanel] = useState(null);
  const toggle = (name) => setPanel((current) => (current === name ? null : name));

  useEffect(() => setPanel(null), [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Click outside or Escape closes whichever panel is open.
  useEffect(() => {
    if (!panel) return undefined;
    const onPointerDown = (event) => {
      if (!headerRef.current?.contains(event.target)) setPanel(null);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setPanel(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [panel]);

  return (
    <header
      ref={headerRef}
      className={`glass sticky top-0 z-(--z-sticky-nav) border-b transition-colors duration-200 ${
        scrolled || panel ? 'border-rule' : 'border-transparent'
      }`}
    >
      <div className="shell flex h-18 items-center gap-2 lg:gap-5">
        <button
          type="button"
          className="icon-btn -ml-2 lg:hidden"
          aria-label={panel === 'mobile' ? 'Close menu' : 'Open menu'}
          aria-expanded={panel === 'mobile'}
          onClick={() => toggle('mobile')}
        >
          {panel === 'mobile' ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>

        <Logo />

        <Link
          to="/"
          className={`ml-3 hidden min-h-11 items-center rounded-full px-4 font-semibold transition-colors duration-200 hover:bg-mint lg:inline-flex ${
            location.pathname === '/' ? 'text-field' : 'text-ink'
          }`}
          aria-current={location.pathname === '/' ? 'page' : undefined}
        >
          Home
        </Link>

        <button
          type="button"
          className={`hidden min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold transition-colors duration-200 hover:bg-mint lg:inline-flex ${
            panel === 'plants' ? 'bg-mint text-field' : 'text-ink'
          }`}
          aria-expanded={panel === 'plants'}
          aria-controls="plants-menu"
          onClick={() => toggle('plants')}
        >
          Plants
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`transition-transform duration-200 ease-out ${panel === 'plants' ? 'rotate-180' : ''}`}
          />
        </button>

        <SearchBar className="mx-auto hidden w-full max-w-md flex-1 md:block" />

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <button
            type="button"
            className="icon-btn md:hidden"
            aria-label="Search plants"
            aria-expanded={panel === 'search'}
            onClick={() => toggle('search')}
          >
            <Search size={22} aria-hidden="true" />
          </button>

          <Link
            to="/wishlist"
            className="icon-btn hidden sm:inline-grid"
            aria-label={`Wishlist, ${plural(wishCount, 'plant')}`}
          >
            <Heart size={22} aria-hidden="true" />
            <Badge count={wishCount} tone="pink" />
          </Link>

          <button
            type="button"
            className="icon-btn"
            aria-label={`Cart, ${plural(cartCount, 'item')}`}
            onClick={openDrawer}
          >
            <ShoppingBag size={22} aria-hidden="true" />
            <Badge count={cartCount} tone="leaf" />
          </button>

          {user ? (
            <button
              type="button"
              className="ml-1 hidden size-11 place-items-center rounded-full bg-field text-sm font-semibold text-field-ink transition-colors duration-200 hover:bg-field-2 sm:grid"
              aria-label={`Account menu for ${user.name}`}
              aria-expanded={panel === 'account'}
              aria-controls="account-menu"
              onClick={() => toggle('account')}
            >
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" width="44" height="44" referrerPolicy="no-referrer" className="size-11 rounded-full object-cover" />
              ) : (
                initials(user.name)
              )}
            </button>
          ) : (
            <button type="button" className="btn btn-quiet btn-sm ml-1 hidden sm:inline-flex" onClick={() => openAuth()}>
              <UserRound size={18} aria-hidden="true" />
              Sign in
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {panel === 'search' && (
          <motion.div key="search" {...PANEL_MOTION} className="shell pb-4 md:hidden">
            <SearchBar autoFocus />
          </motion.div>
        )}

        {panel === 'plants' && (
          <motion.div key="plants" id="plants-menu" {...PANEL_MOTION} className="absolute inset-x-0 top-full hidden lg:block">
            <div className="shell">
              <nav aria-label="Plant categories" className="card mt-2 p-8 shadow-float">
                <ul className="grid grid-cols-5 gap-8">
                  {categories.map((cat) => (
                    <li key={cat.id} className="min-w-0">
                      <Link to={`/category/${cat.slug}`} className="font-display text-xl leading-tight text-field hover:text-leaf">
                        {cat.name}
                      </Link>
                      <p className="mt-1 text-sm text-muted">{plural(cat.plant_count, 'plant')}</p>
                      <ul className="mt-4 space-y-2.5">
                        {cat.subcategories.map((sub) => (
                          <li key={sub.id}>
                            <Link to={`/category/${cat.slug}/${sub.slug}`} className="text-ink-2 hover:text-field hover:underline">
                              {sub.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
                <div className="mt-8 border-t border-rule pt-5">
                  <Link to="/plants" className="link-quiet">
                    Browse all plants
                  </Link>
                </div>
              </nav>
            </div>
          </motion.div>
        )}

        {panel === 'account' && user && (
          <motion.div key="account" {...PANEL_MOTION} className="absolute inset-x-0 top-full">
            <div className="shell flex justify-end">
              <div id="account-menu" className="card mt-2 w-72 p-2 shadow-float">
                <div className="border-b border-rule px-3 pb-3 pt-2">
                  <p className="truncate font-semibold text-ink">{user.name}</p>
                  <p className="truncate text-sm text-muted">{user.email}</p>
                </div>
                <ul className="pt-2">
                  {isAdmin && (
                    <MenuLink to="/admin" icon={LayoutDashboard}>
                      Admin Panel
                    </MenuLink>
                  )}
                  <MenuLink to="/orders" icon={Package}>
                    My orders
                  </MenuLink>
                  <MenuLink to="/wishlist" icon={Heart}>
                    Wishlist
                  </MenuLink>
                  <li>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-3 rounded-field px-3 text-left text-ink-2 transition-colors duration-200 hover:bg-mint hover:text-field"
                      onClick={() => {
                        setPanel(null);
                        signOut();
                      }}
                    >
                      <LogOut size={18} aria-hidden="true" />
                      Sign out
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </motion.div>
        )}

        {panel === 'mobile' && (
          <motion.div key="mobile" {...PANEL_MOTION} className="absolute inset-x-0 top-full lg:hidden">
            <nav aria-label="Menu" className="max-h-[calc(100dvh-var(--nav-h))] overflow-y-auto border-b border-rule bg-paper pb-6">
              <div className="shell">
                <ul className="divide-y divide-rule">
                  <li>
                    <Link to="/" className="flex min-h-14 items-center gap-3 font-display text-xl text-field">
                      <Home size={20} aria-hidden="true" />
                      Home
                    </Link>
                  </li>
                  {categories.map((cat) => (
                    <li key={cat.id}>
                      <details className="group">
                        <summary className="flex min-h-14 list-none items-center justify-between gap-3 font-display text-xl text-field [&::-webkit-details-marker]:hidden">
                          {cat.name}
                          <ChevronDown size={20} aria-hidden="true" className="transition-transform duration-200 ease-out group-open:rotate-180" />
                        </summary>
                        <ul className="space-y-1 pb-4">
                          <li>
                            <Link to={`/category/${cat.slug}`} className="flex min-h-11 items-center font-semibold text-ink">
                              All {cat.name.toLowerCase()} ({cat.plant_count})
                            </Link>
                          </li>
                          {cat.subcategories.map((sub) => (
                            <li key={sub.id}>
                              <Link to={`/category/${cat.slug}/${sub.slug}`} className="flex min-h-11 items-center text-ink-2">
                                {sub.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
                <ul className="mt-4 grid grid-cols-2 gap-3">
                  <li>
                    <Link to="/plants" className="btn btn-soft w-full">
                      All plants
                    </Link>
                  </li>
                  <li>
                    <Link to="/wishlist" className="btn btn-quiet w-full">
                      <Heart size={18} aria-hidden="true" />
                      Wishlist
                    </Link>
                  </li>
                </ul>

                {/* On phones the account lives here, so the top bar never runs out of room. */}
                <div className="mt-5 border-t border-rule pt-5">
                  {user ? (
                    <>
                      <p className="truncate font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-sm text-muted">{user.email}</p>
                      <ul className="mt-4 grid grid-cols-2 gap-3">
                        {isAdmin && (
                          <li className="col-span-2">
                            <Link to="/admin" className="btn btn-soft w-full">
                              <LayoutDashboard size={18} aria-hidden="true" />
                              Admin Panel
                            </Link>
                          </li>
                        )}
                        <li>
                          <Link to="/orders" className="btn btn-quiet w-full">
                            <Package size={18} aria-hidden="true" />
                            My orders
                          </Link>
                        </li>
                        <li>
                          <button
                            type="button"
                            className="btn btn-quiet w-full"
                            onClick={() => {
                              setPanel(null);
                              signOut();
                            }}
                          >
                            <LogOut size={18} aria-hidden="true" />
                            Sign out
                          </button>
                        </li>
                      </ul>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary w-full"
                      onClick={() => {
                        setPanel(null);
                        openAuth();
                      }}
                    >
                      <UserRound size={18} aria-hidden="true" />
                      Sign in or create account
                    </button>
                  )}
                </div>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Badge({ count, tone }) {
  if (!count) return null;
  return (
    <span
      aria-hidden="true"
      className={`tabular absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-semibold ${
        tone === 'pink' ? 'bg-accent text-accent-ink' : 'bg-leaf text-leaf-ink'
      }`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function MenuLink({ to, icon: Icon, children }) {
  return (
    <li>
      <Link
        to={to}
        className="flex min-h-11 items-center gap-3 rounded-field px-3 text-ink-2 transition-colors duration-200 hover:bg-mint hover:text-field"
      >
        <Icon size={18} aria-hidden="true" />
        {children}
      </Link>
    </li>
  );
}

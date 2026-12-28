import { Link, NavLink, Outlet } from 'react-router';
import { ClipboardList, Footprints, Gift, LayoutDashboard, LogOut, Sprout, Store, Tags } from 'lucide-react';
import { LogoMark } from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';

const TABS = [
  { to: '/admin', end: true, label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/products', label: 'Plants', icon: Sprout },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/offers', label: 'Offers', icon: Gift },
  { to: '/admin/visitors', label: 'Visitors', icon: Footprints },
];

/** Sidebar on desktop, bottom tabs on phones. */
export default function AdminLayout() {
  const { user, signOut } = useAuth();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-rule bg-surface p-4 lg:flex">
        <Link to="/admin" className="flex items-center gap-2 rounded-lg px-2 py-1" aria-label="Leafy Paradise admin, overview">
          <LogoMark className="size-7" />
          <span className="font-display text-lg leading-none tracking-[-0.01em]">
            <span className="text-field">Leafy</span> <span className="text-accent">Paradise</span>
          </span>
        </Link>

        <nav className="mt-6" aria-label="Admin sections">
          <ul className="space-y-1">
            {TABS.map(({ to, end, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex min-h-10 items-center gap-3 rounded-field px-3 text-[0.9375rem] font-semibold transition-colors duration-150 ${
                      isActive ? 'bg-mint text-field' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'
                    }`
                  }
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto space-y-1 border-t border-rule pt-4">
          <p className="truncate px-3 text-sm font-semibold text-ink">{user?.name}</p>
          <p className="truncate px-3 pb-2 text-sm text-muted">{user?.email}</p>
          <Link
            to="/"
            className="flex min-h-10 items-center gap-3 rounded-field px-3 text-[0.9375rem] font-semibold text-ink-2 transition-colors duration-150 hover:bg-paper-2 hover:text-ink"
          >
            <Store size={18} aria-hidden="true" />
            View the shop
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-10 w-full items-center gap-3 rounded-field px-3 text-left text-[0.9375rem] font-semibold text-ink-2 transition-colors duration-150 hover:bg-paper-2 hover:text-ink"
          >
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-(--z-sticky-nav) flex h-14 items-center justify-between gap-3 border-b border-rule bg-surface px-4 lg:hidden">
          <Link to="/admin" className="flex items-center gap-2 rounded-lg" aria-label="Leafy Paradise admin, overview">
            <LogoMark className="size-7" />
            <span className="font-semibold text-ink">Admin</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link to="/" className="btn btn-sm btn-quiet">
              <Store size={16} aria-hidden="true" />
              Shop
            </Link>
            <button type="button" className="icon-btn" onClick={signOut} aria-label="Sign out">
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <main id="main" className="@container mx-auto w-full max-w-7xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-6">
          <Outlet />
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-(--z-sticky-nav) border-t border-rule bg-surface lg:hidden"
        aria-label="Admin sections"
      >
        <ul className="grid grid-cols-6">
          {TABS.map(({ to, end, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold transition-colors duration-150 ${
                    isActive ? 'text-leaf' : 'text-muted'
                  }`
                }
              >
                <Icon size={22} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

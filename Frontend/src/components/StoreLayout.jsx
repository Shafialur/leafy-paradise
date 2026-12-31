import { Outlet, useLocation } from 'react-router';
import ServiceBar from './ServiceBar';
import Navbar from './Navbar';
import ScrollLeaf from './ScrollLeaf';
import Footer from './Footer';
import CartDrawer from './CartDrawer';
import FloatingWhatsApp from './FloatingWhatsApp';
import OccasionShow from './OccasionShow';

/** Chrome shared by every customer page. */
export default function StoreLayout() {
  // Plant pages pin a buy bar to the bottom on phones; leave room so it never covers the footer.
  const onPlantPage = useLocation().pathname.startsWith('/plant/');
  return (
    <>
      <a
        href="#main"
        className="btn btn-primary fixed left-4 top-3 z-(--z-toast) -translate-y-24 focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <ServiceBar />
      <Navbar />
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <div className={onPlantPage ? 'pb-18 lg:pb-0' : undefined}>
        <Footer />
      </div>
      <CartDrawer />
      <ScrollLeaf />
      <FloatingWhatsApp />
      {/* The festive layer of an occasion (lib/occasions.js). Nothing on an ordinary day. */}
      <OccasionShow />
    </>
  );
}

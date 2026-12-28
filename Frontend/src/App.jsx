import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ToastProvider } from './context/ToastContext';
import { MotionProvider } from './context/MotionContext';
import { AuthProvider } from './context/AuthContext';
import { CatalogProvider } from './context/CatalogContext';
import { OffersProvider } from './context/OffersContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import StoreLayout from './components/StoreLayout';
import ScrollToTop from './components/ScrollToTop';
import AuthModal from './components/AuthModal';
import VisitTracker from './components/VisitTracker';
import Home from './pages/Home';
import CatalogPage from './pages/CatalogPage';
import ProductPage from './pages/ProductPage';
import WishlistPage from './pages/WishlistPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderPlacedPage from './pages/OrderPlacedPage';
import OrdersPage from './pages/OrdersPage';
import NotFound from './pages/NotFound';
import AdminRoute from './pages/admin/AdminRoute';

const AdminApp = lazy(() => import('./pages/admin'));

function AdminLoading() {
  return (
    <div className="grid min-h-dvh place-items-center text-muted" role="status">
      Opening the admin panel…
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        {/* Follows the device's reduced-motion setting unless the visitor chooses otherwise in the footer. */}
        <MotionProvider>
          <AuthProvider>
            <CatalogProvider>
              <OffersProvider>
              <CartProvider>
                <WishlistProvider>
                  <ScrollToTop />
                  <VisitTracker />
                  <Routes>
                    <Route element={<StoreLayout />}>
                      <Route index element={<Home />} />
                      <Route path="plants" element={<CatalogPage mode="all" />} />
                      <Route path="category/:slug" element={<CatalogPage mode="category" />} />
                      <Route path="category/:slug/:sub" element={<CatalogPage mode="category" />} />
                      <Route path="search" element={<CatalogPage mode="search" />} />
                      <Route path="plant/:slug" element={<ProductPage />} />
                      <Route path="wishlist" element={<WishlistPage />} />
                      <Route path="checkout" element={<CheckoutPage />} />
                      <Route path="order/:code" element={<OrderPlacedPage />} />
                      <Route path="orders" element={<OrdersPage />} />
                      <Route path="*" element={<NotFound />} />
                    </Route>
                    <Route
                      path="admin/*"
                      element={
                        <AdminRoute>
                          <Suspense fallback={<AdminLoading />}>
                            <AdminApp />
                          </Suspense>
                        </AdminRoute>
                      }
                    />
                  </Routes>
                  <AuthModal />
                </WishlistProvider>
              </CartProvider>
              </OffersProvider>
            </CatalogProvider>
          </AuthProvider>
        </MotionProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

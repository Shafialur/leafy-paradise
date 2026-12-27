import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);
const EMPTY = {
  items: [],
  offer: null,
  summary: { item_count: 0, total_retail: 0, total_amount: 0, savings: 0, has_unavailable_items: false },
};

export function CartProvider({ children }) {
  const { user, requireAuth } = useAuth();
  const toast = useToast();
  const [cart, setCart] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);

  const setBusy = useCallback((id, on) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCart((await api.get('/cart')).data);
    } catch {
      /* The drawer shows the last known cart; the next action reports any error. */
    } finally {
      setLoading(false);
    }
  }, []);

  // The cart lives on the server, per account.
  useEffect(() => {
    if (user) refresh();
    else setCart(EMPTY);
  }, [user, refresh]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  /** Add a plant. Guests are asked to sign in first, then the add completes by itself. */
  const add = useCallback(
    (product, quantity = 1) =>
      requireAuth(
        async () => {
          setBusy(product.id, true);
          try {
            const { data } = await api.post('/cart', { product_id: product.id, quantity });
            setCart(data);
            toast.success(`${product.name} added to your cart.`, {
              action: { label: 'View cart', onClick: () => setDrawerOpen(true) },
            });
            return true;
          } catch (err) {
            toast.error(err.message);
            return false;
          } finally {
            setBusy(product.id, false);
          }
        },
        { reason: `Sign in to add ${product.name} to your cart.` }
      ),
    [requireAuth, setBusy, toast]
  );

  const setQuantity = useCallback(
    async (productId, quantity) => {
      setBusy(productId, true);
      try {
        setCart((await api.patch(`/cart/${productId}`, { quantity })).data);
      } catch (err) {
        toast.error(err.message);
      } finally {
        setBusy(productId, false);
      }
    },
    [setBusy, toast]
  );

  const remove = useCallback(
    async (productId) => {
      setBusy(productId, true);
      try {
        setCart((await api.delete(`/cart/${productId}`)).data);
      } catch (err) {
        toast.error(err.message);
      } finally {
        setBusy(productId, false);
      }
    },
    [setBusy, toast]
  );

  const clearLocal = useCallback(() => setCart(EMPTY), []);

  const value = useMemo(
    () => ({
      cart,
      loading,
      count: cart.items.reduce((sum, item) => sum + item.quantity, 0),
      isBusy: (id) => busyIds.has(id),
      drawerOpen,
      openDrawer,
      closeDrawer,
      add,
      setQuantity,
      remove,
      refresh,
      clearLocal,
    }),
    [cart, loading, busyIds, drawerOpen, openDrawer, closeDrawer, add, setQuantity, remove, refresh, clearLocal]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user, requireAuth } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems((await api.get('/wishlist')).data.items);
    } catch {
      /* Hearts simply stay empty; toggling reports any real error. */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) refresh();
    else setItems([]);
  }, [user, refresh]);

  /**
   * Heart toggle. Normally the heart flips at once and re-syncs if the server refuses.
   * Right after a sign-in it only ever saves: the guest tapped an empty heart, so a plant
   * already saved on their account must not be toggled off.
   */
  const toggle = useCallback(
    (product) =>
      requireAuth(
        async ({ replayed }) => {
          if (replayed) {
            try {
              const { data } = await api.get('/wishlist');
              if (data.items.some((p) => p.id === product.id)) {
                setItems(data.items);
                toast.success(`${product.name} is already in your wishlist.`);
                return;
              }
              await api.post('/wishlist', { product_id: product.id });
              await refresh();
              toast.success(`${product.name} saved to your wishlist.`);
            } catch (err) {
              toast.error(err.message);
            }
            return;
          }

          setItems((list) =>
            list.some((p) => p.id === product.id) ? list.filter((p) => p.id !== product.id) : [product, ...list]
          );
          try {
            await api.post('/wishlist', { product_id: product.id });
          } catch (err) {
            toast.error(err.message);
            refresh();
          }
        },
        { reason: `Sign in to save ${product.name} to your wishlist.` }
      ),
    [requireAuth, refresh, toast]
  );

  const value = useMemo(() => {
    const ids = new Set(items.map((p) => p.id));
    return { items, loading, count: items.length, has: (id) => ids.has(id), toggle, refresh };
  }, [items, loading, toggle, refresh]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { cacheKey, readCache, writeCache } from '../lib/cache';

const KEY = cacheKey('/offers');

// Until the shop has answered: no minimum to mention, and payment on WhatsApp only.
const NO_RULES = { min_order_amount: 0, online_payment: false };

const OffersContext = createContext({ offers: [], primary: null, checkout: NO_RULES, ready: false, reload: () => {} });

/**
 * The offers running right now, and the two buying rules that arrive with
 * them. `primary` is the easiest offer to reach, shown most prominently.
 * `checkout` says the smallest order the shop accepts (min_order_amount, 0 for
 * none) and whether paying online is switched on (online_payment). `ready` is
 * false until the shop has answered once, while `checkout` is still a guess.
 */
export function OffersProvider({ children }) {
  const [data, setData] = useState(() => readCache(KEY));

  const reload = useCallback(() => {
    api
      .get('/offers')
      .then(({ data: fresh }) => {
        writeCache(KEY, fresh);
        setData(fresh);
      })
      .catch(() => {}); // Keep whatever is showing; the shop works without offers too.
  }, []);

  useEffect(reload, [reload]);

  const value = useMemo(() => {
    const offers = data?.offers || [];
    return { offers, primary: offers[0] || null, checkout: data?.checkout || NO_RULES, ready: Boolean(data?.checkout), reload };
  }, [data, reload]);
  return <OffersContext.Provider value={value}>{children}</OffersContext.Provider>;
}

export function useOffers() {
  return useContext(OffersContext);
}

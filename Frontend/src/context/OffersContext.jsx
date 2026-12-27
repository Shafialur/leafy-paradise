import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { cacheKey, readCache, writeCache } from '../lib/cache';

const KEY = cacheKey('/offers');

const OffersContext = createContext({ offers: [], primary: null, reload: () => {} });

/** The offers running right now. `primary` is the easiest one to reach, shown most prominently. */
export function OffersProvider({ children }) {
  const [offers, setOffers] = useState(() => readCache(KEY)?.offers || []);

  const reload = useCallback(() => {
    api
      .get('/offers')
      .then(({ data }) => {
        writeCache(KEY, data);
        setOffers(data.offers);
      })
      .catch(() => {}); // Keep whatever is showing; the shop works without offers too.
  }, []);

  useEffect(reload, [reload]);

  const value = useMemo(() => ({ offers, primary: offers[0] || null, reload }), [offers, reload]);
  return <OffersContext.Provider value={value}>{children}</OffersContext.Provider>;
}

export function useOffers() {
  return useContext(OffersContext);
}

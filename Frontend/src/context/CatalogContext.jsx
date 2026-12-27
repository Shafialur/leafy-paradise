import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../lib/api';
import { cacheKey, readCache, writeCache } from '../lib/cache';

const KEY = cacheKey('/categories');

const CatalogContext = createContext(null);

/** Loads the category tree once; every menu, pill and breadcrumb reads it from here. */
export function CatalogProvider({ children }) {
  // Start from the last saved tree so menus and category pills appear at once.
  const [state, setState] = useState(() => {
    const saved = readCache(KEY);
    return { categories: saved?.categories || [], loading: !saved, error: null };
  });

  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: s.categories.length === 0, error: null }));
    api
      .get('/categories')
      .then(({ data }) => {
        writeCache(KEY, data);
        setState({ categories: data.categories, loading: false, error: null });
      })
      .catch((err) =>
        // Keep a saved tree on screen if the refresh fails.
        setState((s) => (s.categories.length ? { ...s, loading: false } : { categories: [], loading: false, error: err.message }))
      );
  }, []);

  useEffect(load, [load]);

  const value = useMemo(() => {
    const bySlug = new Map();
    for (const cat of state.categories) {
      bySlug.set(cat.slug, { ...cat, parent: null });
      for (const sub of cat.subcategories) bySlug.set(sub.slug, { ...sub, parent: cat });
    }
    return { ...state, bySlug, reload: load };
  }, [state, load]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider');
  return ctx;
}

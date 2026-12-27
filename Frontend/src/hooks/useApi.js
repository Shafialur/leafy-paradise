import { useCallback, useEffect, useState } from 'react';
import api, { isCancel } from '../lib/api';
import { cacheKey, isCacheable, readCache, writeCache } from '../lib/cache';

/**
 * GET a resource and track loading / error / data.
 * Pass `null` as the url to skip the request. `params` is compared by value.
 *
 * Public catalogue requests are answered from the last saved copy first, so
 * the page paints at once, and are then refreshed from the server. `loading`
 * is true only while there is nothing to show yet.
 */
export default function useApi(url, params) {
  const key = url ? cacheKey(url, params) : null;
  const cacheable = Boolean(url) && isCacheable(url);

  const [state, setState] = useState(() => {
    const cached = cacheable ? readCache(key) : null;
    return { data: cached, loading: Boolean(url) && !cached, error: null, key };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url) {
      setState({ data: null, loading: false, error: null, key: null });
      return undefined;
    }
    const controller = new AbortController();
    const cached = cacheable ? readCache(key) : null;
    setState((s) => {
      const data = cached || (s.key === key ? s.data : null);
      // Keep "loading" for requests whose previous result is on screen (they dim while updating).
      return { data, loading: !cached, error: null, key };
    });
    api
      .get(url, { params, signal: controller.signal })
      .then(({ data }) => {
        if (cacheable) writeCache(key, data);
        setState({ data, loading: false, error: null, key });
      })
      .catch((err) => {
        if (isCancel(err)) return;
        // A saved copy is better than an error screen: keep showing it.
        setState((s) => (s.key === key && s.data && cacheable ? { ...s, loading: false } : { data: null, loading: false, error: err, key }));
      });
    return () => controller.abort();
    // `key` captures url + params by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Start each new page at the top. Two exceptions:
 *  - a link to a section (for example /#ordering) goes to that section;
 *  - links that only refine the current list (filter chips, sorting) pass
 *    state.keepScroll and stay where they are.
 */
export default function ScrollToTop() {
  const { pathname, hash, state } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      // The sections above the target load their plants a moment after the
      // page appears and push it down, so aim again once things have settled.
      const timers = [80, 600, 1500].map((delay) =>
        setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), delay)
      );
      return () => timers.forEach(clearTimeout);
    }
    if (state?.keepScroll) return undefined;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return undefined;
    // Only a change of path or section counts as a new destination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash]);

  return null;
}

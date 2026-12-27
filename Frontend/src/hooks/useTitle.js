import { useEffect } from 'react';

const BASE = 'Leafy Paradise';

/** Sets the browser tab title for the current page. */
export default function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${BASE}` : `${BASE} | Plants bring life to your space`;
  }, [title]);
}

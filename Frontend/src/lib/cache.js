/**
 * A small "show what we had, then refresh" cache for the public catalogue.
 *
 * The home page needs the plant list before it knows which photos to load, so
 * a first paint used to wait for the API. With this, a returning visitor sees
 * the last catalogue at once while a fresh copy loads behind it.
 *
 * Only public, non-personal endpoints are cached. Carts, orders, wishlists and
 * everything under /admin always come straight from the server.
 */
const PREFIX = 'lp_cache:';
const MAX_AGE = 24 * 60 * 60 * 1000; // older than a day: wait for fresh data instead
const MAX_ENTRIES = 24;
const MAX_BYTES = 300 * 1024;
const CACHEABLE = /^\/(products|categories|offers)(\/|$)/;

const memory = new Map();

export function cacheKey(url, params) {
  return `${url}?${JSON.stringify(params || {})}`;
}

export function isCacheable(url) {
  return CACHEABLE.test(url);
}

export function readCache(key) {
  const hit = memory.get(key);
  if (hit) return hit.data;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (Date.now() - entry.time > MAX_AGE) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    memory.set(key, entry);
    return entry.data;
  } catch {
    return null;
  }
}

export function writeCache(key, data) {
  const entry = { time: Date.now(), data };
  memory.set(key, entry);
  try {
    const raw = JSON.stringify(entry);
    if (raw.length > MAX_BYTES) return;
    localStorage.setItem(PREFIX + key, raw);
    prune();
  } catch {
    /* Storage full or unavailable: the in-memory copy still serves this visit. */
  }
}

/** Keep storage small: drop the oldest entries beyond the limit. */
function prune() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const name = localStorage.key(i);
    if (name && name.startsWith(PREFIX)) keys.push(name);
  }
  if (keys.length <= MAX_ENTRIES) return;
  const aged = keys
    .map((name) => {
      try {
        return { name, time: JSON.parse(localStorage.getItem(name)).time || 0 };
      } catch {
        return { name, time: 0 };
      }
    })
    .sort((a, b) => a.time - b.time);
  for (const { name } of aged.slice(0, keys.length - MAX_ENTRIES)) localStorage.removeItem(name);
}

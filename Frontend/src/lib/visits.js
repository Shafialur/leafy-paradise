/**
 * Visitor counting for the admin's Visitors page.
 *
 * While someone browses the shop, this sends the server a small note a few
 * times: two random codes (one for this visit, one for this browser), the
 * seconds spent so far and the number of pages opened. A guest's note carries
 * no name, phone number or address. When a customer is signed in, the note
 * also carries their sign-in, so the owner can see which customer visited
 * (the sign-in box tells customers so). Nothing here can slow down or break a
 * page: every step is wrapped so a failure is silent.
 *
 * Not counted: the owner (any browser that has signed in as admin), the admin
 * pages, automated browsers, and the developer's local copy of the site.
 */
import { tokenStore } from './api';

const ENDPOINT = `${(import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '')}/visits`;

const VISITOR_KEY = 'lp_visitor';
const VISIT_KEY = 'lp_visit';
const STAFF_KEY = 'lp_staff';

const HEX_ID = /^[0-9a-f]{32}$/;
const VISIT_GAP_MS = 30 * 60 * 1000; // away this long, and the next page starts a new visit
const IDLE_MS = 60 * 1000; // no touch, scroll or key for this long: the clock stops
const TICK_SECONDS = 5;
const MAX_SECONDS = 4 * 60 * 60;
const REPORT_AT = [10, 30, 60]; // seconds of browsing at which a note is sent; after that, every minute
const SERVER_GAP_MS = 2500; // the server skips a second note from the same visit inside two seconds

let visitorId = null;
let visit = null;
let lastActive = 0;
let reportedSeconds = -1;
let reportedPages = 0;
let reportedAt = 0;
let listening = false;

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is blocked (private mode): the visit is still counted, only not remembered.
  }
}

function randomId() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** True on a browser that has signed in as admin. The owner's own browsing is not a customer visit. */
export function isStaffDevice() {
  return read(STAFF_KEY) === '1';
}

export function markStaffDevice() {
  write(STAFF_KEY, '1');
  visit = null;
}

function countable() {
  if (import.meta.env.DEV) return false;
  if (typeof navigator === 'undefined' || navigator.webdriver) return false;
  return !isStaffDevice();
}

function savedVisit() {
  try {
    const saved = JSON.parse(read(VISIT_KEY));
    return saved && HEX_ID.test(saved.id) ? saved : null;
  } catch {
    return null;
  }
}

function save() {
  write(VISIT_KEY, JSON.stringify(visit));
}

/** Another tab of the shop may have moved the same visit forward: take the larger numbers. */
function mergeOtherTabs() {
  const saved = savedVisit();
  if (!saved || saved.id !== visit.id) return;
  visit.seconds = Math.max(visit.seconds, Number(saved.seconds) || 0);
  visit.pages = Math.max(visit.pages, Number(saved.pages) || 0);
}

function beginVisit(path) {
  const known = read(VISITOR_KEY);
  const returning = HEX_ID.test(known || '');
  visitorId = returning ? known : randomId();
  if (!returning) write(VISITOR_KEY, visitorId);

  const query = new URLSearchParams(window.location.search);
  visit = {
    id: randomId(),
    last: Date.now(),
    seconds: 0,
    pages: 1,
    path: path.slice(0, 120),
    // Kept short: the server reads only the site name, and a note has a size limit.
    ref: (document.referrer || '').slice(0, 300),
    from: (query.get('from') || query.get('utm_source') || '').slice(0, 40),
    back: returning,
  };
  reportedSeconds = -1;
  reportedPages = 0;
  save();
}

/** The signed-in customer's token, or nothing for a guest. */
function signIn() {
  try {
    return tokenStore.get() || undefined;
  } catch {
    return undefined;
  }
}

function report() {
  if (!visit) return;
  reportedSeconds = visit.seconds;
  reportedPages = visit.pages;
  reportedAt = Date.now();
  const body = JSON.stringify({
    u: signIn(),
    s: visit.id,
    v: visitorId,
    t: visit.seconds,
    p: visit.pages,
    path: visit.path,
    ref: visit.ref,
    from: visit.from,
    back: visit.back ? 1 : 0,
  });
  try {
    // A beacon is delivered even while the page is closing. Plain text keeps it to a single request.
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return;
    fetch(ENDPOINT, {
      method: 'POST',
      body,
      keepalive: true,
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain' },
    }).catch(() => {});
  } catch {
    // Counting is never worth an error on the page.
  }
}

function reportDue() {
  const next = REPORT_AT.find((seconds) => seconds > reportedSeconds) ?? reportedSeconds + 60;
  return visit.seconds >= next;
}

function tick() {
  if (!visit || document.visibilityState !== 'visible') return;
  const now = Date.now();
  if (now - lastActive > IDLE_MS) return;

  if (now - visit.last > VISIT_GAP_MS) {
    beginVisit(window.location.pathname);
    report();
    return;
  }
  mergeOtherTabs();
  visit.seconds = Math.min(MAX_SECONDS, visit.seconds + TICK_SECONDS);
  visit.last = now;
  save();
  if (reportDue()) report();
}

function flush() {
  if (visit && (visit.seconds !== reportedSeconds || visit.pages !== reportedPages)) report();
}

function listen() {
  if (listening) return;
  listening = true;
  const touch = () => {
    lastActive = Date.now();
  };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart']) {
    window.addEventListener(type, touch, { passive: true, capture: true });
  }
  window.setInterval(tick, TICK_SECONDS * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else touch();
  });
  window.addEventListener('pagehide', flush);
}

/** Call when a customer signs in part-way through a visit, so the visit takes their name at once. */
export function customerSignedIn() {
  try {
    if (!visit || !countable()) return;
    // Right after another note this one would be skipped by the server, so it waits its turn.
    window.setTimeout(() => {
      try {
        report();
      } catch {
        // Counting is never worth an error on the page.
      }
    }, Math.max(0, reportedAt + SERVER_GAP_MS - Date.now()));
  } catch {
    // Counting is never worth an error on the page.
  }
}

/** Call on every page of the shop a customer opens. The first call starts (or resumes) the visit. */
export function pageOpened(path) {
  try {
    if (!countable() || path.startsWith('/admin')) return;
    lastActive = Date.now();

    if (!visit) {
      const saved = savedVisit();
      const known = read(VISITOR_KEY);
      if (saved && HEX_ID.test(known || '') && Date.now() - saved.last < VISIT_GAP_MS) {
        // A reload or a second tab inside the same visit: carry on from where it was.
        visitorId = known;
        visit = { ...saved, seconds: Number(saved.seconds) || 0, pages: (Number(saved.pages) || 0) + 1, last: Date.now() };
        reportedSeconds = -1;
        reportedPages = 0;
        save();
      } else {
        beginVisit(path);
      }
      listen();
      report();
      return;
    }

    if (Date.now() - visit.last > VISIT_GAP_MS) {
      beginVisit(path);
      report();
      return;
    }
    mergeOtherTabs();
    visit.pages += 1;
    visit.last = Date.now();
    save();
  } catch {
    // Counting is never worth an error on the page.
  }
}

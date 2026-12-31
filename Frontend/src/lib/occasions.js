/**
 * Occasions the shop celebrates.
 *
 * While today's date (India time) falls between an entry's `from` and `until`,
 * the storefront dresses up for it: an opening show the first time a visitor
 * arrives, a greeting in the home page hero that plays it again, falling
 * petals, a festive top bar and a puff of petals when a plant goes in the cart.
 * The day after `until`, all of it is gone by itself. Nothing needs removing.
 *
 * To celebrate something new, add an entry to OCCASIONS:
 *
 *   id        A name of your own, like 'diwali-2027'. It is also how the shop
 *             remembers that a visitor has seen the opening, so a new id shows
 *             the opening to everyone again.
 *   from      First day it shows, as 'YYYY-MM-DD'.
 *   until     Last day it shows.
 *   word      Written in lights during the opening. Keep it short, up to
 *             about six characters: '2027', 'DIWALI', 'HOLI'.
 *   greeting  The line above the word.
 *   wish      The line below it.
 *   hero      The greeting on the home page.
 *   palette   'gold' (lights, pinks and gold), 'rose' (pinks and cream) or
 *             'leaf' (greens and gold).
 *   card      The scratch card that flies in after the opening. It appears
 *             only while an offer is switched on in the admin, and what is
 *             under the gold is that offer, so the two can never disagree.
 *             `title` and `line` head the card, `cover` is written on the
 *             gold, `action` is the button. `picksUpTo` suggests three
 *             in-stock plants at or under that price, a new three each time
 *             (0 for plants at any price). Leave `card` out for no card.
 *
 * To end one early, bring `until` forward. To see one before its first day,
 * open the shop with ?occasion=<id> at the end of the address.
 */
const OCCASIONS = [
  {
    id: 'new-year-2027',
    from: '2026-12-31',
    until: '2027-01-07',
    word: '2027',
    greeting: 'Happy New Year',
    wish: 'With love from Leafy Paradise',
    hero: 'Happy New Year 2027',
    palette: 'gold',
    card: {
      title: 'A New Year gift for you',
      line: "Start the New Year with nature's love.",
      cover: 'Scratch here',
      action: 'Grab the offer',
      picksUpTo: 199,
    },
  },
];

// The nursery's clock: an occasion starts and ends at midnight in India, wherever the visitor is.
const INDIA = '+05:30';

function running(now) {
  return (
    OCCASIONS.find((o) => now >= Date.parse(`${o.from}T00:00:00${INDIA}`) && now <= Date.parse(`${o.until}T23:59:59.999${INDIA}`)) || null
  );
}

function askedFor() {
  try {
    const id = new URLSearchParams(window.location.search).get('occasion');
    return OCCASIONS.find((o) => o.id === id) || null;
  } catch {
    return null;
  }
}

const previewed = askedFor();

/** The occasion being celebrated on this visit, or null on an ordinary day. */
export const occasion = previewed || running(Date.now());

/** True when the address asked for it: the opening then plays on every visit, to make it easy to check. */
export const isPreview = Boolean(previewed);

const SEEN_KEY = 'lp_occasion_seen';

export function openingSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === occasion?.id;
  } catch {
    return false;
  }
}

export function markOpeningSeen() {
  try {
    localStorage.setItem(SEEN_KEY, occasion.id);
  } catch {
    /* Private browsing: the opening simply greets this visitor again next time. */
  }
}

// Two small signals, so the pages that start a celebration need not know how it is drawn.
export const PLAY_EVENT = 'lp:occasion-play';
export const CART_ADD_EVENT = 'lp:cart-add';

/** Play the opening again (the greeting on the home page calls this). */
export function playOpening() {
  window.dispatchEvent(new Event(PLAY_EVENT));
}

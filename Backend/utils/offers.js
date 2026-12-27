const { query } = require('../config/db');

/**
 * Work out which offers an order of `plantCount` plants has unlocked, and the
 * nearest one it has not reached yet.
 *
 * `run` is the query function to use. Inside a transaction pass one bound to
 * that connection, so the offers are read consistently with the order.
 */
async function evaluateOffers(plantCount, run = query) {
  const offers = await run(
    `SELECT id, title, description, min_plants, gift_label
       FROM offers
      WHERE is_active = 1
      ORDER BY min_plants, id`
  );
  const unlocked = offers.filter((o) => plantCount >= o.min_plants);
  const next = offers.find((o) => plantCount < o.min_plants) || null;
  return {
    plant_count: plantCount,
    unlocked,
    next: next ? { ...next, remaining: next.min_plants - plantCount } : null,
  };
}

/** The line saved on an order to record what the customer earned. */
function giftNote(unlocked) {
  if (!unlocked.length) return null;
  return unlocked.map((o) => `${o.gift_label} (${o.title})`).join('; ').slice(0, 300);
}

module.exports = { evaluateOffers, giftNote };

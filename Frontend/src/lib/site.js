/** Brand and owner details shown across the storefront. */
const whatsappNumber = (import.meta.env.VITE_WHATSAPP_NUMBER || '918147439467').replace(/\D/g, '');

export const site = {
  name: 'Leafy Paradise',
  tagline: 'Plants Bring Life to Your Space',
  taglineWords: ['Plants', 'Greenery', 'Good Vibes'],
  owner: 'Moumita Mondal',
  ownerFirst: 'Moumita',
  phoneDisplay: '+91 81474 39467',
  phoneHref: 'tel:+918147439467',
  email: 'moumitam1003@gmail.com',
  emailHref: 'mailto:moumitam1003@gmail.com',
  locationLines: ['District North 24 Parganas', 'West Bengal 743287'],
  instagramHandle: 'leafy.paradise.in',
  instagramUrl: 'https://www.instagram.com/leafy.paradise.in',
  // The courier that carries every order, and the page where a tracking ID is entered.
  courier: { name: 'DTDC', trackUrl: 'https://www.dtdc.com/track-your-shipment/' },
  whatsappNumber,
  serviceNote: 'Pan-India, safe nursery dispatch and delivery',
};

/** wa.me link that opens a chat with the nursery, optionally with a prefilled message. */
export function whatsappLink(text) {
  const base = `https://wa.me/${site.whatsappNumber}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * Opens WhatsApp for a plant that is sold out: the shopper asks when it is
 * back and for something like it, which gives the nursery a reason to reply
 * with what is in stock.
 */
export function soldOutAsk(plant) {
  const url = `${window.location.origin}/plant/${plant.slug}`;
  return whatsappLink(
    `Hi ${site.ownerFirst}, I wanted the ${plant.name} but it is sold out on ${site.name}. When will it be back? Until then, can you suggest a plant like it?\n${url}`
  );
}

/** wa.me link to any Indian mobile number (used by the admin to message a customer). */
export function whatsappTo(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * How buying works, in the nursery's own terms. Every page that mentions
 * payment or returns reads these, so the wording stays the same everywhere.
 */
export const policy = {
  payment: 'Payment comes before dispatch, by QR code on WhatsApp.',
  // Used instead of `payment` once paying online is switched on (see useOffers().checkout).
  paymentWithOnline: 'Payment comes before dispatch: online by UPI or card, or by QR code on WhatsApp.',
  returns: "Plants are living things, so we can't take returns.",
};

/**
 * Paying online is announced at checkout before it is switched on, so customers
 * know it is coming. The announcement gives way to the real option by itself on
 * the day the shop can take online payments (useOffers().checkout.online_payment).
 * `when` is a promise made in public, read as "Arriving in ...": change it here
 * if the date moves, or set `announce` to false to say nothing at all.
 */
export const onlineSoon = {
  announce: true,
  when: '3 to 4 working days',
};

/** How a payment made online reads to a person: "UPI", "Card". */
const PAID_BY = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' };

export function paidBy(method) {
  return PAID_BY[method] || 'Online';
}

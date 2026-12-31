import api from './api';
import { site } from './site';

/**
 * Paying online. Razorpay's own window opens over the page and takes the
 * payment (any UPI app, a card, netbanking); card and UPI details never touch
 * this site. The server then checks Razorpay's signature before the order
 * counts as paid.
 */
const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
// Razorpay's window takes one colour, as a hex code: the shop's leaf green.
const WINDOW_COLOUR = '#15803D';

let loading = null;

/** Loads Razorpay's window once, the first time it is needed. Safe to call early to warm it up. */
export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const fail = () => {
        loading = null; // let the next press try again
        reject(new Error('The payment window could not load. Check your connection and try again.'));
      };
      const script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      script.onload = () => (window.Razorpay ? resolve() : fail());
      script.onerror = () => {
        script.remove();
        fail();
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

/**
 * Take the customer through paying for an order that is already placed.
 * Resolves with
 *   { status: 'paid', order }   the money arrived and the order is confirmed
 *   { status: 'closed' }        they shut the window without paying
 * and rejects with a readable Error when something goes wrong.
 */
export async function payForOrder(code) {
  const base = `/orders/${encodeURIComponent(code)}/payment`;
  const [{ data }] = await Promise.all([api.post(base), loadRazorpay()]);
  // The money had already arrived (paid in the UPI app, with this page closed).
  if (data.paid) return { status: 'paid', order: data.order };

  const { checkout } = data;
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (settle, value) => {
      if (done) return;
      done = true;
      settle(value);
    };

    const sheet = new window.Razorpay({
      key: checkout.key,
      order_id: checkout.order_id,
      amount: checkout.amount,
      currency: checkout.currency,
      name: site.name,
      description: checkout.description,
      prefill: checkout.prefill,
      theme: { color: WINDOW_COLOUR },
      modal: { ondismiss: () => finish(resolve, { status: 'closed' }) },
      handler: async (response) => {
        try {
          const verified = await api.post(`${base}/verify`, response);
          finish(resolve, { status: 'paid', order: verified.data.order });
        } catch (err) {
          // The money may have gone through even though this report did not: have the server ask Razorpay.
          try {
            const checked = await api.post(`${base}/sync`);
            if (checked.data.order.payment.status === 'paid') {
              finish(resolve, { status: 'paid', order: checked.data.order });
              return;
            }
          } catch {
            /* fall through to the first error */
          }
          finish(reject, err);
        }
      },
    });
    sheet.open();
  });
}

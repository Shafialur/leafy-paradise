/**
 * Paying for an order online with Razorpay.
 *
 * The order is placed first, exactly like a WhatsApp order: it is saved as
 * Pending and its plants are held. Paying is a second step on that saved
 * order, so a payment that is abandoned or fails loses nothing: the customer
 * can try again, or pay by QR code on WhatsApp instead.
 */
const env = require('../config/env');
const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { loadOrders } = require('../utils/format');
const razorpay = require('../utils/razorpay');
const payments = require('../utils/payments');

// An unpaid Razorpay order is offered again for this long before a new one is made.
const REUSE_MINUTES = 30;

/** The signed-in customer's own order, by its code. Anyone else's order reads as not found. */
async function ownOrder(req) {
  const code = v.str(req.params.code, 'code', { max: 20 });
  const [order] = await query(
    'SELECT id, order_code, status, total_amount, customer_name, phone FROM orders WHERE order_code = ? AND user_id = ?',
    [code, req.user.id]
  );
  if (!order) throw new HttpError(404, 'Order not found');
  return order;
}

async function fullOrder(id) {
  const [order] = await loadOrders('WHERE o.id = ?', [id]);
  return order;
}

/**
 * POST /api/orders/:code/payment
 * Opens a payment for a pending order. Answers either
 *   { paid: false, checkout: { key, order_id, amount, ... } }  what Razorpay's window needs, or
 *   { paid: true, order }                                      the money had already arrived.
 */
async function startPayment(req, res) {
  const order = await ownOrder(req);
  if (!(await payments.onlineEnabled())) {
    throw new HttpError(503, 'Online payment is not available right now. Please pay on WhatsApp instead.');
  }
  if (order.status === 'Cancelled') throw new HttpError(409, 'This order was cancelled, so it cannot be paid for.');

  // The customer may have paid already, in their UPI app with this page closed. Look before asking again.
  await payments.syncWithRazorpay(order.id).catch(() => {});
  const summary = (await payments.summariesFor([order.id])).get(order.id);
  if (summary.status === 'paid') return res.json({ paid: true, order: await fullOrder(order.id) });

  if (order.status !== 'Pending') {
    throw new HttpError(409, 'This order is already confirmed. Message us on WhatsApp if you still need to pay.');
  }
  const amountPaise = razorpay.toPaise(order.total_amount);
  if (amountPaise < 100) throw new HttpError(400, 'This order has nothing to pay.');

  // Reopening the window within a few minutes continues the same Razorpay order. A changed total starts a new one.
  const [recent] = await query(
    `SELECT razorpay_order_id FROM order_payments
      WHERE order_id = ? AND status = 'created' AND amount = ?
        AND created_at > CURRENT_TIMESTAMP - INTERVAL ${REUSE_MINUTES} MINUTE
      ORDER BY id DESC LIMIT 1`,
    [order.id, order.total_amount]
  );
  let razorpayOrderId = recent?.razorpay_order_id;
  if (!razorpayOrderId) {
    const created = await razorpay.createOrder({
      amountPaise,
      receipt: order.order_code,
      notes: { order_code: order.order_code },
    });
    razorpayOrderId = created.id;
    await query('INSERT INTO order_payments (order_id, razorpay_order_id, amount) VALUES (?, ?, ?)', [
      order.id, razorpayOrderId, order.total_amount,
    ]);
  }

  res.json({
    paid: false,
    checkout: {
      key: env.razorpay.keyId,
      order_id: razorpayOrderId,
      amount: amountPaise,
      currency: 'INR',
      description: `Order ${order.order_code}`,
      prefill: { name: order.customer_name, email: req.user.email, contact: `+91${order.phone}` },
    },
  });
}

/**
 * POST /api/orders/:code/payment/verify  { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 * What the page sends the moment Razorpay says the payment went through. The
 * signature is checked with the key secret before anything is believed.
 */
async function verifyPayment(req, res) {
  const order = await ownOrder(req);
  const body = req.body || {};
  const claimedOrderId = v.str(body.razorpay_order_id, 'razorpay_order_id', { max: 40 });
  const paymentId = v.str(body.razorpay_payment_id, 'razorpay_payment_id', { max: 40 });
  const signature = v.str(body.razorpay_signature, 'razorpay_signature', { max: 128 });

  // The signature is checked against a Razorpay order this server made for this very order.
  const [attempt] = (await payments.tableReady())
    ? await query('SELECT razorpay_order_id, amount FROM order_payments WHERE order_id = ? AND razorpay_order_id = ?', [
        order.id, claimedOrderId,
      ])
    : [];
  if (!attempt || !razorpay.paymentSignatureIsValid(attempt.razorpay_order_id, paymentId, signature)) {
    throw new HttpError(400, 'We could not confirm this payment. If money left your account, message us on WhatsApp with your order code.');
  }

  // Make sure the money is captured. If Razorpay cannot be reached, the signature alone is proof of payment.
  const payment = await razorpay.fetchPayment(paymentId).catch(() => null);
  if (payment) {
    const settled = payment.order_id === attempt.razorpay_order_id && (await razorpay.settle(payment, razorpay.toPaise(attempt.amount)));
    if (!settled) {
      throw new HttpError(409, 'That payment did not go through. If money left your account, your bank returns it within a few working days. You can try again, or pay on WhatsApp.');
    }
  }

  await payments.recordPaid({ razorpayOrderId: attempt.razorpay_order_id, paymentId, method: payment?.method });
  res.json({ order: await fullOrder(order.id) });
}

/**
 * POST /api/orders/:code/payment/sync
 * "Did my payment arrive?" Asks Razorpay about a payment that was started and
 * never reported back, then returns the order as it now stands.
 */
async function syncPayment(req, res) {
  const order = await ownOrder(req);
  await payments.syncWithRazorpay(order.id);
  res.json({ order: await fullOrder(order.id) });
}

/**
 * POST /api/payments/razorpay/webhook   (called by Razorpay, not by the shop's pages)
 * Razorpay reports each captured payment here as well. This is what confirms
 * an order when the customer's phone never made it back to the shop after
 * paying. The body arrives raw (see app.js) because the signature covers its
 * exact bytes.
 */
async function razorpayWebhook(req, res) {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!razorpay.webhookSignatureIsValid(raw, req.get('x-razorpay-signature') || '')) {
    return res.status(400).json({ error: 'Invalid signature' });
  }

  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Body is not valid JSON' });
  }

  const payment = event?.payload?.payment?.entity;
  const isPaid = event?.event === 'payment.captured' || event?.event === 'order.paid';
  if (isPaid && payment?.id && payment.order_id && (await payments.tableReady())) {
    await payments.recordPaid({ razorpayOrderId: payment.order_id, paymentId: payment.id, method: payment.method });
  }
  // Every other event is acknowledged and ignored, so Razorpay does not keep resending it.
  return res.json({ received: true });
}

module.exports = { startPayment, verifyPayment, syncPayment, razorpayWebhook };

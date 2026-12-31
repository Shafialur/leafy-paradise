/**
 * What the shop knows about online payments, kept in the order_payments table:
 * one row for each time a customer opened Razorpay for an order.
 *
 * An order paid on WhatsApp has no row here, and nothing in this file runs for
 * it. That keeps the WhatsApp way of buying exactly as it was.
 */
const { query, withTransaction } = require('../config/db');
const razorpay = require('./razorpay');

/**
 * The table is added by `npm run init-db`. Until it is there the shop simply
 * does not offer online payment, so updating the code first can never break it.
 */
let tableOn = false;
let tableCheckedAt = 0;

async function tableReady() {
  if (tableOn) return true;
  if (Date.now() - tableCheckedAt < 60000) return false;
  tableCheckedAt = Date.now();
  const rows = await query(
    `SELECT 1 FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = 'order_payments'`
  );
  tableOn = rows.length > 0;
  return tableOn;
}

/** Can a customer pay online right now? Needs the Razorpay keys and the table. */
async function onlineEnabled() {
  return razorpay.isConfigured() && (await tableReady());
}

const NOT_STARTED = { status: 'none', method: null, amount: null, payment_id: null, paid_at: null, paid_count: 0 };

/**
 * The payment line of each order, by order id:
 *   status      'paid', 'started' (Razorpay was opened, no money yet) or 'none'
 *   amount      rupees received online
 *   paid_count  more than 1 means the customer paid twice and one payment needs refunding
 */
async function summariesFor(orderIds) {
  const byOrder = new Map(orderIds.map((id) => [id, { ...NOT_STARTED }]));
  if (orderIds.length === 0 || !(await tableReady())) return byOrder;

  const rows = await query(
    `SELECT order_id, status, amount, razorpay_payment_id, method, paid_at
       FROM order_payments
      WHERE order_id IN (${orderIds.map(() => '?').join(', ')})
      ORDER BY id`,
    orderIds
  );
  for (const row of rows) {
    const summary = byOrder.get(row.order_id);
    if (row.status === 'paid') {
      summary.status = 'paid';
      summary.method = row.method;
      summary.amount = Math.round(((summary.amount || 0) + Number(row.amount)) * 100) / 100;
      summary.payment_id = row.razorpay_payment_id;
      summary.paid_at = summary.paid_at || row.paid_at;
      summary.paid_count += 1;
    } else if (summary.status === 'none') {
      summary.status = 'started';
    }
  }
  return byOrder;
}

/**
 * Mark one Razorpay order as paid and move the shop's order on to Confirmed.
 * Safe to call twice for the same payment: the page and the webhook both
 * report it, and whichever arrives second changes nothing.
 * Returns the shop's order id, or null when the Razorpay order is not ours.
 */
async function recordPaid({ razorpayOrderId, paymentId, method }) {
  return withTransaction(async (conn) => {
    const [[attempt]] = await conn.query(
      'SELECT id, order_id, status FROM order_payments WHERE razorpay_order_id = ? FOR UPDATE',
      [razorpayOrderId]
    );
    if (!attempt) return null;
    if (attempt.status !== 'paid') {
      await conn.query(
        `UPDATE order_payments
            SET status = 'paid', razorpay_payment_id = ?, method = ?, paid_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
        [String(paymentId).slice(0, 40), method ? String(method).slice(0, 20) : null, attempt.id]
      );
      // Paid is confirmed: the order is ready for the nursery to pack. A cancelled order stays cancelled.
      await conn.query("UPDATE orders SET status = 'Confirmed' WHERE id = ? AND status = 'Pending'", [attempt.order_id]);
    }
    return attempt.order_id;
  });
}

/**
 * Ask Razorpay whether money has arrived for an order whose payment was
 * started and never reported back: the customer paid in their UPI app and
 * closed the page, or the connection dropped at the last step.
 * Returns true when a payment was found and recorded.
 */
async function syncWithRazorpay(orderId) {
  if (!(await onlineEnabled())) return false;
  const open = await query(
    "SELECT razorpay_order_id, amount FROM order_payments WHERE order_id = ? AND status = 'created' ORDER BY id DESC LIMIT 3",
    [orderId]
  );
  for (const attempt of open) {
    const { items = [] } = await razorpay.listOrderPayments(attempt.razorpay_order_id);
    for (const payment of items) {
      if (await razorpay.settle(payment, razorpay.toPaise(attempt.amount))) {
        await recordPaid({ razorpayOrderId: attempt.razorpay_order_id, paymentId: payment.id, method: payment.method });
        return true;
      }
    }
  }
  return false;
}

module.exports = { tableReady, onlineEnabled, summariesFor, recordPaid, syncWithRazorpay };

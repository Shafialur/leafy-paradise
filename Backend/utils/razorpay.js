/**
 * Razorpay, the gateway behind "Pay online": UPI apps (GPay, PhonePe, Paytm,
 * BHIM), cards and netbanking.
 *
 * How one payment goes:
 *   1. The server asks Razorpay for an "order" of the exact amount.
 *   2. The customer pays it in Razorpay's own window on the shop's page.
 *   3. Razorpay hands the page a signature; the server checks it with the key
 *      secret, which never leaves the server. Only then is the order paid.
 *
 * The secret also signs every request made here, so this file is the only
 * place that talks to Razorpay.
 */
const crypto = require('crypto');
const env = require('../config/env');
const HttpError = require('./httpError');

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 15000;

/** Both keys are needed. Without them the shop sells by WhatsApp alone. */
function isConfigured() {
  return Boolean(env.razorpay.keyId && env.razorpay.keySecret);
}

async function call(method, path, body) {
  const credentials = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64');
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${credentials}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(502, 'We could not reach the payment service. Please try again in a moment.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const reason = data?.error?.description || `HTTP ${response.status}`;
    const err = new HttpError(502, 'The payment service is not answering properly. Please try again in a moment.');
    err.reason = reason;
    console.error(`Razorpay ${method} ${path}: ${reason}`);
    throw err;
  }
  return data;
}

/** Rupees to paise, the unit Razorpay counts in. */
function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

/** A Razorpay order: the right to pay exactly this amount, once. `receipt` is the shop's order code. */
function createOrder({ amountPaise, receipt, notes }) {
  return call('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
}

/** Every payment tried against one Razorpay order: { items: [{ id, status, method, ... }] }. */
function listOrderPayments(razorpayOrderId) {
  return call('GET', `/orders/${encodeURIComponent(razorpayOrderId)}/payments`);
}

function fetchPayment(paymentId) {
  return call('GET', `/payments/${encodeURIComponent(paymentId)}`);
}

function capturePayment(paymentId, amountPaise) {
  return call('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: 'INR' });
}

/**
 * True once the money is the shop's. Razorpay captures a payment by itself
 * unless the account is set to manual capture; a payment still waiting
 * ("authorized") is captured here, so an order is never confirmed on money
 * that would later be sent back.
 */
async function settle(payment, amountPaise) {
  if (payment.status === 'captured') return true;
  if (payment.status !== 'authorized') return false;
  try {
    await capturePayment(payment.id, amountPaise);
    return true;
  } catch {
    // Razorpay may have captured it in the same moment: look again.
    const fresh = await fetchPayment(payment.id).catch(() => null);
    return fresh?.status === 'captured';
  }
}

function sameText(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** The signature the customer's browser brings back after paying. */
function paymentSignatureIsValid(razorpayOrderId, paymentId, signature) {
  if (!env.razorpay.keySecret) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpay.keySecret)
    .update(`${razorpayOrderId}|${paymentId}`)
    .digest('hex');
  return sameText(expected, signature);
}

/** The signature on a webhook, made over the exact bytes Razorpay sent. */
function webhookSignatureIsValid(rawBody, signature) {
  if (!env.razorpay.webhookSecret) return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  return sameText(expected, signature);
}

module.exports = {
  isConfigured,
  toPaise,
  createOrder,
  listOrderPayments,
  fetchPayment,
  settle,
  paymentSignatureIsValid,
  webhookSignatureIsValid,
};

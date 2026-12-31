import { rupees } from './format';

const IST = 'Asia/Kolkata';
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayLabel = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit' });
const dateTimeLabel = new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** The Indian calendar day (YYYY-MM-DD) a moment falls on. The nursery's "today" is India's today. */
export function istDay(value = new Date()) {
  return dayKey.format(new Date(value));
}

/** A day `offset` days away from an Indian calendar day, as YYYY-MM-DD. */
export function shiftDay(day, offset) {
  const date = new Date(`${day}T12:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + offset);
  return istDay(date);
}

/** "Today", "Yesterday", or "Fri, 25 Dec 2026". */
export function dayHeading(day) {
  const today = istDay();
  if (day === today) return 'Today';
  if (day === shiftDay(today, -1)) return 'Yesterday';
  return dayLabel.format(new Date(`${day}T12:00:00+05:30`));
}

export function istTime(value) {
  return timeLabel.format(new Date(value));
}

export function istDateTime(value) {
  return dateTimeLabel.format(new Date(value));
}

/** The delivery address exactly as it goes on a parcel or into a courier form. */
export function addressText(order) {
  return [order.customer_name, order.phone, order.address, `${order.city} - ${order.pincode}`].join('\n');
}

/** Everything about one order as plain text, for pasting into WhatsApp or a note. */
export function orderText(order) {
  const lines = [`Order ${order.order_code} (${istDateTime(order.created_at)})`, `Status: ${order.status}`, '', addressText(order), '', 'Plants:'];
  order.items.forEach((item, i) => {
    lines.push(`${i + 1}. ${item.product_name} x ${item.quantity} = ${rupees(item.line_total)}`);
  });
  lines.push('', `Total: ${rupees(order.total_amount)}`);
  if (order.payment?.status === 'paid') lines.push(`Paid online: ${rupees(order.payment.amount)} (Razorpay ${order.payment.payment_id})`);
  if (order.gift_note) lines.push(`Free gift: ${order.gift_note}`);
  if (order.tracking_id) lines.push(`DTDC tracking ID: ${order.tracking_id}`);
  if (order.notes) lines.push(`Note: ${order.notes}`);
  return lines.join('\n');
}

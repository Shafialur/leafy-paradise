import { rupees } from './format';

/**
 * The WhatsApp message a customer sends after placing an order, asking for the payment QR code. The API returns
 * the same text when the order is placed; this rebuilds it for orders opened later.
 */
export function buildOrderMessage(order) {
  const lines = ['Hi Leafy Paradise, I have placed this order. Please send the QR code so I can pay.', '', `*Order ${order.order_code}*`, ''];
  order.items.forEach((item, i) => {
    lines.push(`${i + 1}. ${item.product_name} × ${item.quantity} = ${rupees(item.line_total)}`);
  });
  lines.push('');
  if (order.savings > 0) {
    lines.push(`MRP: ~${rupees(order.total_retail)}~`);
    lines.push(`*Total: ${rupees(order.total_amount)}*`);
    lines.push(`Savings: ${rupees(order.savings)}`);
  } else {
    lines.push(`*Total: ${rupees(order.total_amount)}*`);
  }
  if (order.gift_note) lines.push('', `*Free gift:* ${order.gift_note}`);
  lines.push('', '*Deliver to*', order.customer_name, order.phone, `${order.address}, ${order.city} - ${order.pincode}`);
  if (order.notes) lines.push('', `Note: ${order.notes}`);
  return lines.join('\n');
}

/** The message a customer who has paid online can send: which order, how much, and the payment to look up. */
export function buildPaidMessage(order) {
  return [
    `Hi Leafy Paradise, I have paid online for my order.`,
    '',
    `*Order ${order.order_code}*`,
    `Paid: ${rupees(order.payment.amount)}`,
    `Payment ID: ${order.payment.payment_id}`,
  ].join('\n');
}

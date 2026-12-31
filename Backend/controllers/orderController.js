const env = require('../config/env');
const { query, withTransaction } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { rupees, loadOrders } = require('../utils/format');
const { evaluateOffers, giftNote } = require('../utils/offers');

const round2 = (n) => Math.round(n * 100) / 100;

/** Year in India, so an order placed at 1 a.m. IST on 1 January gets the new year's code. */
function indianYear(date = new Date()) {
  return Number(new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(date));
}

/** The message the customer sends to the nursery on WhatsApp: the order, and a request for the payment QR code. */
function buildWhatsappText(order) {
  const lines = [
    'Hi Leafy Paradise, I have placed this order. Please send the QR code so I can pay.',
    '',
    `*Order ${order.order_code}*`,
    '',
  ];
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

function whatsappPayload(order) {
  const text = buildWhatsappText(order);
  return {
    text,
    url: env.whatsappNumber ? `https://wa.me/${env.whatsappNumber}?text=${encodeURIComponent(text)}` : null,
  };
}

/** POST /api/orders  { customer_name, phone, address, city, pincode, notes? }  Checks out the whole cart. */
async function createOrder(req, res) {
  const body = req.body || {};
  const userId = req.user.id;
  const details = {
    customer_name: v.str(body.customer_name ?? req.user.name, 'customer_name', { max: 120 }),
    phone: v.phone(body.phone ?? req.user.phone),
    address: v.str(body.address, 'address', { min: 5, max: 500 }),
    city: v.str(body.city, 'city', { max: 80 }),
    pincode: v.pincode(body.pincode),
    notes: v.str(body.notes, 'notes', { optional: true, max: 1000 }),
  };

  const orderId = await withTransaction(async (conn) => {
    // Lock the cart and its products (in id order, to avoid deadlocks) until commit.
    const [lines] = await conn.query(
      `SELECT ci.product_id, ci.quantity, p.name, p.retail_price, p.selling_price, p.stock_qty, p.is_active
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
        WHERE ci.user_id = ?
        ORDER BY ci.product_id
        FOR UPDATE`,
      [userId]
    );
    if (lines.length === 0) throw new HttpError(400, 'Your cart is empty');

    const problems = [];
    for (const l of lines) {
      if (!l.is_active) problems.push({ product_id: l.product_id, name: l.name, problem: 'No longer available' });
      else if (l.quantity > l.stock_qty) {
        problems.push({
          product_id: l.product_id,
          name: l.name,
          problem: l.stock_qty === 0 ? 'Out of stock' : `Only ${l.stock_qty} left in stock`,
        });
      }
    }
    if (problems.length) {
      throw new HttpError(409, 'Some plants in your cart are unavailable, please update your cart', problems);
    }

    const totalRetail = round2(lines.reduce((sum, l) => sum + Number(l.retail_price) * l.quantity, 0));
    const totalAmount = round2(lines.reduce((sum, l) => sum + Number(l.selling_price) * l.quantity, 0));

    // The cart and checkout pages stop a small order kindly, long before this. This is the rule itself.
    if (totalAmount < env.minOrderAmount) {
      throw new HttpError(
        400,
        `Orders start at ${rupees(env.minOrderAmount)}. Add plants worth ${rupees(round2(env.minOrderAmount - totalAmount))} more to place this one.`
      );
    }

    // Offers are judged on the whole order, e.g. any 3 plants earn a free one.
    const plantCount = lines.reduce((sum, l) => sum + l.quantity, 0);
    const offers = await evaluateOffers(plantCount, (sql, params) => conn.query(sql, params).then(([rows]) => rows));
    const gift = giftNote(offers.unlocked);

    // Next gap-free number for this year. The row lock serialises concurrent checkouts.
    const year = indianYear();
    await conn.query(
      'INSERT INTO order_counters (year, last_seq) VALUES (?, 1) ON DUPLICATE KEY UPDATE last_seq = last_seq + 1',
      [year]
    );
    const [[counter]] = await conn.query('SELECT last_seq FROM order_counters WHERE year = ?', [year]);
    const orderCode = `LP-${year}-${String(counter.last_seq).padStart(4, '0')}`;

    const [inserted] = await conn.query(
      `INSERT INTO orders
         (order_code, user_id, customer_name, phone, address, city, pincode, total_retail, total_amount, notes, gift_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderCode, userId, details.customer_name, details.phone, details.address,
        details.city, details.pincode, totalRetail, totalAmount, details.notes, gift,
      ]
    );
    const newOrderId = inserted.insertId;

    await conn.query(
      `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, unit_retail)
       VALUES ${lines.map(() => '(?, ?, ?, ?, ?, ?)').join(', ')}`,
      lines.flatMap((l) => [newOrderId, l.product_id, l.name, l.quantity, Number(l.selling_price), Number(l.retail_price)])
    );

    for (const l of lines) {
      const [updated] = await conn.query(
        'UPDATE products SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?',
        [l.quantity, l.product_id, l.quantity]
      );
      if (updated.affectedRows !== 1) {
        throw new HttpError(409, `${l.name} just sold out, please update your cart`);
      }
    }

    await conn.query('DELETE FROM cart_items WHERE user_id = ?', [userId]);
    // Remember the phone for next checkout if the profile has none yet.
    await conn.query('UPDATE users SET phone = ? WHERE id = ? AND phone IS NULL', [details.phone, userId]);

    return newOrderId;
  });

  const [order] = await loadOrders('WHERE o.id = ?', [orderId]);
  res.status(201).json({ order, whatsapp: whatsappPayload(order) });
}

/** GET /api/orders  The signed-in customer's orders, newest first. */
async function listMyOrders(req, res) {
  const { page, limit, offset } = v.pagination(req.query, { defaultLimit: 20, maxLimit: 50 });
  const [{ total }] = await query('SELECT COUNT(*) AS total FROM orders WHERE user_id = ?', [req.user.id]);
  const orders = await loadOrders('WHERE o.user_id = ?', [req.user.id], { limit, offset });
  res.json({
    orders,
    pagination: { page, limit, total: Number(total), total_pages: Math.ceil(Number(total) / limit) },
  });
}

module.exports = { createOrder, listMyOrders, buildWhatsappText };

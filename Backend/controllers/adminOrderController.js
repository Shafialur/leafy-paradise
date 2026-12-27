const env = require('../config/env');
const { query, withTransaction } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { loadOrders } = require('../utils/format');

const STATUSES = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];
const ACTIVE_STATUSES = ['Pending', 'Confirmed', 'Dispatched'];

// The nursery works on Indian time, so "today" and every date filter mean an
// Indian calendar day, wherever the server and the database happen to run.
const IST = 'Asia/Kolkata';
const istDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' });
const istTimeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: false });

/** YYYY-MM-DD in India for a moment in time. */
function istDate(date = new Date()) {
  return istDateFormat.format(date);
}

/** The instant an Indian calendar day begins. */
function istDayStart(day) {
  return new Date(`${day}T00:00:00+05:30`);
}

function parseDay(value, field) {
  const day = v.queryValue(value);
  if (!day) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(istDayStart(day).getTime())) {
    throw new HttpError(400, `${field} must be a date like 2026-12-27`);
  }
  return day;
}

/**
 * WHERE clause shared by the list and the export, so a download always
 * contains exactly what the screen is showing.
 *   status   one status, or "active" for Pending + Confirmed + Dispatched
 *   search   order code, customer name, phone or city
 *   from,to  Indian calendar days, inclusive
 *   ids      comma-separated order ids (the orders ticked on screen)
 */
function buildOrderFilters(q) {
  const where = [];
  const params = [];

  const status = v.queryValue(q.status);
  if (status) {
    if (status === 'active') {
      where.push(`o.status IN (${ACTIVE_STATUSES.map(() => '?').join(', ')})`);
      params.push(...ACTIVE_STATUSES);
    } else {
      where.push('o.status = ?');
      params.push(v.oneOf(status, 'status', STATUSES));
    }
  }

  const search = (v.queryValue(q.search) || '').trim().slice(0, 100);
  if (search) {
    const pattern = v.likePattern(search);
    where.push('(o.order_code LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ? OR o.city LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const from = parseDay(q.from, 'from');
  const to = parseDay(q.to, 'to');
  if (from) {
    where.push('o.created_at >= ?');
    params.push(istDayStart(from));
  }
  if (to) {
    const end = istDayStart(to);
    end.setUTCDate(end.getUTCDate() + 1); // up to, not including, the next day
    where.push('o.created_at < ?');
    params.push(end);
  }

  const ids = (v.queryValue(q.ids) || '')
    .split(',')
    .map((part) => Number(part))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 500);
  if (ids.length) {
    where.push(`o.id IN (${ids.map(() => '?').join(', ')})`);
    params.push(...ids);
  }

  return { whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

/** GET /api/admin/orders?status=&search=&from=&to=&page=&limit= */
async function listOrders(req, res) {
  const { whereSql, params } = buildOrderFilters(req.query);
  const { page, limit, offset } = v.pagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const [[summary], orders] = await Promise.all([
    query(`SELECT COUNT(*) AS total, COALESCE(SUM(o.total_amount), 0) AS amount FROM orders o ${whereSql}`, params),
    loadOrders(whereSql, params, { limit, offset }),
  ]);

  res.json({
    orders,
    // What the whole filtered set adds up to, not just this page.
    summary: { total_amount: Number(summary.amount) },
    pagination: { page, limit, total: Number(summary.total), total_pages: Math.ceil(Number(summary.total) / limit) },
  });
}

/**
 * One spreadsheet cell. Customer-typed text (names, addresses, notes) is
 * neutralised if it starts like a formula, so opening the file in Excel can
 * never run something a customer typed.
 */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const EXPORT_LIMIT = 5000;

/**
 * GET /api/admin/orders/export   same filters as the list, plus ids=
 * Returns a CSV file (one row per order) that opens directly in Excel.
 */
async function exportOrders(req, res) {
  const { whereSql, params } = buildOrderFilters(req.query);
  const orders = await loadOrders(whereSql, params, { limit: EXPORT_LIMIT, offset: 0 });

  const header = [
    'Order code', 'Date', 'Time', 'Status', 'Customer', 'Phone', 'Address', 'City', 'PIN code',
    'Plants', 'Plant count', 'MRP total', 'Order total', 'Customer saved', 'Free gift', 'DTDC tracking ID', 'Note',
  ];
  const rows = orders.map((o) => {
    const placed = new Date(o.created_at);
    return [
      o.order_code,
      istDate(placed),
      istTimeFormat.format(placed),
      o.status,
      o.customer_name,
      o.phone,
      o.address,
      o.city,
      o.pincode,
      o.items.map((item) => `${item.product_name} x ${item.quantity}`).join('; '),
      o.plant_count,
      o.total_retail,
      o.total_amount,
      o.savings,
      o.gift_note,
      o.tracking_id,
      o.notes,
    ];
  });

  // The BOM tells Excel the file is UTF-8, so names in any script show correctly.
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="leafy-paradise-orders-${istDate()}.csv"`);
  res.setHeader('X-Order-Count', String(orders.length));
  res.send(csv);
}

/**
 * PATCH /api/admin/orders/:id/status  { status }
 * Cancelling puts the stock back. A cancelled order is final, so its stock is
 * never restored twice.
 */
async function updateOrderStatus(req, res) {
  const id = v.id(req.params.id);
  const status = v.oneOf((req.body || {}).status, 'status', STATUSES);

  await withTransaction(async (conn) => {
    const [[order]] = await conn.query('SELECT id, status FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status === status) return;
    if (order.status === 'Cancelled') throw new HttpError(409, 'A cancelled order cannot be changed');

    await conn.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    if (status === 'Cancelled') {
      await conn.query(
        `UPDATE products p
           JOIN order_items oi ON oi.product_id = p.id
            SET p.stock_qty = p.stock_qty + oi.quantity
          WHERE oi.order_id = ?`,
        [id]
      );
    }
  });

  const [order] = await loadOrders('WHERE o.id = ?', [id]);
  res.json({ order });
}

/**
 * PATCH /api/admin/orders/:id
 * Edit an order after talking to the customer: who it is for, where it goes,
 * which plants and how many, the price of each, the free gift, and the status.
 *
 * Body (send only what changes):
 *   customer_name, phone, address, city, pincode, notes, gift_note,
 *   tracking_id  the courier tracking ID, shown to the customer under My orders,
 *   status  (anything except Cancelled; cancelling has its own endpoint),
 *   items   the complete new list of lines, each one either
 *             { id, quantity, unit_price? }          an existing line, kept
 *             { product_id, quantity, unit_price? }  a plant being added
 *           Lines left out are removed.
 *
 * Stock follows the edit inside one transaction: extra plants are taken from
 * stock, removed ones go back, and the order totals are recalculated.
 */
async function updateOrder(req, res) {
  const id = v.id(req.params.id);
  const body = req.body || {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  const fields = {};
  if (has('customer_name')) fields.customer_name = v.str(body.customer_name, 'customer_name', { max: 120 });
  if (has('phone')) fields.phone = v.phone(body.phone);
  if (has('address')) fields.address = v.str(body.address, 'address', { min: 5, max: 500 });
  if (has('city')) fields.city = v.str(body.city, 'city', { max: 80 });
  if (has('pincode')) fields.pincode = v.pincode(body.pincode);
  if (has('notes')) fields.notes = v.str(body.notes, 'notes', { optional: true, max: 1000 });
  if (has('gift_note')) fields.gift_note = v.str(body.gift_note, 'gift_note', { optional: true, max: 300 });
  if (has('tracking_id')) fields.tracking_id = v.str(body.tracking_id, 'tracking_id', { optional: true, max: 40 });
  if (has('status')) {
    fields.status = v.oneOf(body.status, 'status', STATUSES);
    if (fields.status === 'Cancelled') {
      throw new HttpError(400, 'Cancel an order from its status menu, not while editing it');
    }
  }

  let items = null;
  if (has('items')) {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new HttpError(400, 'An order needs at least one plant');
    }
    if (body.items.length > 50) throw new HttpError(400, 'An order can hold at most 50 different plants');
    items = body.items.map((raw, i) => {
      const line = raw && typeof raw === 'object' ? raw : {};
      const parsed = { quantity: v.int(line.quantity, `items[${i}].quantity`, { min: 1, max: 500 }) };
      if (!v.isBlank(line.id)) parsed.id = v.id(line.id, `items[${i}].id`);
      else parsed.product_id = v.id(line.product_id, `items[${i}].product_id`);
      if (!v.isBlank(line.unit_price)) parsed.unit_price = v.price(line.unit_price, `items[${i}].unit_price`);
      return parsed;
    });
  }

  if (!items && Object.keys(fields).length === 0) throw new HttpError(400, 'No changes to save');

  await withTransaction(async (conn) => {
    const [[order]] = await conn.query('SELECT id, status FROM orders WHERE id = ? FOR UPDATE', [id]);
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status === 'Cancelled') throw new HttpError(409, 'A cancelled order cannot be edited');

    if (items) {
      const [existing] = await conn.query(
        'SELECT id, product_id, quantity, unit_price FROM order_items WHERE order_id = ? ORDER BY id',
        [id]
      );
      const existingById = new Map(existing.map((row) => [row.id, row]));

      // 1. The lines the order will have. A plant added twice, or added when the
      //    order already has it, is merged into one line.
      const lines = [];
      const lineByProduct = new Map();
      for (const item of items.filter((it) => it.id)) {
        const row = existingById.get(item.id);
        if (!row) throw new HttpError(409, 'This order changed while you were editing it. Reload it and try again.');
        if (lines.some((l) => l.existing === row)) throw new HttpError(400, 'The same order line was sent twice');
        const line = { existing: row, product_id: row.product_id, quantity: item.quantity, unit_price: item.unit_price ?? Number(row.unit_price) };
        lines.push(line);
        if (row.product_id) lineByProduct.set(row.product_id, line);
      }
      for (const item of items.filter((it) => !it.id)) {
        const same = lineByProduct.get(item.product_id);
        if (same) {
          same.quantity += item.quantity;
          if (item.unit_price !== undefined) same.unit_price = item.unit_price;
          continue;
        }
        const line = { existing: null, product_id: item.product_id, quantity: item.quantity, unit_price: item.unit_price };
        lines.push(line);
        lineByProduct.set(item.product_id, line);
      }

      // 2. How much more (or less) of each plant the order now holds.
      const change = new Map();
      for (const row of existing) {
        if (row.product_id) change.set(row.product_id, (change.get(row.product_id) || 0) - row.quantity);
      }
      for (const line of lines) {
        if (line.product_id) change.set(line.product_id, (change.get(line.product_id) || 0) + line.quantity);
      }

      // 3. Lock those plants (in id order, like checkout does) and move the stock.
      const productIds = [...change.keys()].sort((a, b) => a - b);
      const products = new Map();
      if (productIds.length) {
        const [rows] = await conn.query(
          `SELECT id, name, retail_price, selling_price, stock_qty FROM products
            WHERE id IN (${productIds.map(() => '?').join(', ')}) ORDER BY id FOR UPDATE`,
          productIds
        );
        for (const p of rows) products.set(p.id, p);
      }
      for (const line of lines.filter((l) => !l.existing)) {
        const product = products.get(line.product_id);
        if (!product) throw new HttpError(400, 'One of the plants you added no longer exists');
        line.name = product.name;
        line.unit_retail = Number(product.retail_price);
        if (line.unit_price === undefined) line.unit_price = Number(product.selling_price);
      }
      for (const productId of productIds) {
        const product = products.get(productId);
        const delta = change.get(productId);
        if (!product || delta === 0) continue; // plant deleted since the order, or unchanged
        if (delta > 0 && product.stock_qty < delta) {
          throw new HttpError(
            409,
            product.stock_qty > 0
              ? `Only ${product.stock_qty} more ${product.name} in stock. Raise its stock under Plants first, then save this order.`
              : `${product.name} is out of stock. Raise its stock under Plants first, then save this order.`
          );
        }
        if (delta > 0) {
          await conn.query('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?', [delta, productId]);
        } else {
          await conn.query('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?', [-delta, productId]);
        }
      }

      // 4. Write the lines.
      const kept = new Set(lines.filter((l) => l.existing).map((l) => l.existing.id));
      const removed = existing.filter((row) => !kept.has(row.id)).map((row) => row.id);
      if (removed.length) {
        await conn.query(`DELETE FROM order_items WHERE id IN (${removed.map(() => '?').join(', ')})`, removed);
      }
      for (const line of lines) {
        if (line.existing) {
          await conn.query('UPDATE order_items SET quantity = ?, unit_price = ? WHERE id = ?', [
            line.quantity, line.unit_price, line.existing.id,
          ]);
        } else {
          await conn.query(
            `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, unit_retail)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [id, line.product_id, line.name, line.quantity, line.unit_price, line.unit_retail]
          );
        }
      }

      // 5. Totals, from what is now saved. A price set above the MRP never shows as a negative saving.
      const [[totals]] = await conn.query(
        `SELECT COALESCE(SUM(quantity * unit_price), 0) AS amount,
                COALESCE(SUM(quantity * GREATEST(COALESCE(unit_retail, unit_price), unit_price)), 0) AS retail
           FROM order_items WHERE order_id = ?`,
        [id]
      );
      fields.total_amount = Number(totals.amount);
      fields.total_retail = Number(totals.retail);
    }

    const columns = Object.keys(fields);
    if (columns.length) {
      await conn.query(
        `UPDATE orders SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
        [...columns.map((c) => fields[c]), id]
      );
    }
  });

  const [order] = await loadOrders('WHERE o.id = ?', [id]);
  res.json({ order });
}

/** GET /api/admin/stats */
async function getStats(req, res) {
  const today = istDate();
  const todayStart = istDayStart(today);
  const monthStart = istDayStart(`${today.slice(0, 8)}01`);

  const [row] = await query(
    `SELECT
       (SELECT COUNT(*) FROM products) AS total_products,
       (SELECT COUNT(*) FROM products WHERE is_active = 1) AS active_products,
       (SELECT COUNT(*) FROM orders WHERE status IN (?, ?, ?)) AS active_orders,
       (SELECT COUNT(*) FROM orders WHERE status = 'Pending') AS pending_orders,
       (SELECT COUNT(*) FROM products WHERE is_active = 1 AND stock_qty <= ?) AS low_stock_count,
       (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customer_count,
       (SELECT COUNT(*) FROM orders WHERE created_at >= ? AND status <> 'Cancelled') AS today_orders,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE created_at >= ? AND status <> 'Cancelled') AS today_amount,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status = 'Pending') AS pending_amount,
       (SELECT COUNT(*) FROM orders WHERE status = 'Confirmed') AS to_dispatch,
       (SELECT COALESCE(SUM(total_amount), 0) FROM orders
         WHERE created_at >= ? AND status IN ('Confirmed', 'Dispatched', 'Delivered')) AS month_paid_amount`,
    [...ACTIVE_STATUSES, env.lowStockThreshold, todayStart, todayStart, monthStart]
  );

  const stats = Object.fromEntries(Object.entries(row).map(([k, n]) => [k, Number(n)]));
  res.json({ ...stats, low_stock_threshold: env.lowStockThreshold });
}

module.exports = { listOrders, exportOrders, updateOrderStatus, updateOrder, getStats };

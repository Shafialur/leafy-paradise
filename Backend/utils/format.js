const { query } = require('../config/db');
const { summariesFor, onlineEnabled } = require('./payments');

const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/** ₹1,23,456 for whole rupees, ₹1,23,456.50 when there are paise. */
function rupees(amount) {
  const n = Math.round((Number(amount) || 0) * 100) / 100;
  return Number.isInteger(n) ? inrWhole.format(n) : inrPaise.format(n);
}

function discountPercent(retail, selling) {
  const mrp = Number(retail);
  const price = Number(selling);
  if (!(mrp > 0) || !(price < mrp)) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Columns selected for a product, joined with its category and subcategory.
 * Use as: SELECT ${PRODUCT_COLUMNS} FROM products p ${PRODUCT_JOINS} WHERE ...
 */
const PRODUCT_COLUMNS = `
  p.id, p.category_id, p.subcategory_id, p.name, p.botanical_name, p.slug,
  p.description, p.care_sunlight, p.care_water, p.care_difficulty,
  p.retail_price, p.selling_price, p.stock_qty, p.is_featured, p.is_active,
  p.image_url, p.gallery_urls, p.created_at, p.updated_at,
  c.name AS category_name, c.slug AS category_slug,
  sc.name AS subcategory_name, sc.slug AS subcategory_slug`;

const PRODUCT_JOINS = `
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories sc ON sc.id = p.subcategory_id`;

/** Shape a products row (selected with PRODUCT_COLUMNS) for the API. */
function formatProduct(row) {
  return {
    id: row.id,
    name: row.name,
    botanical_name: row.botanical_name,
    slug: row.slug,
    description: row.description,
    care: {
      sunlight: row.care_sunlight,
      water: row.care_water,
      difficulty: row.care_difficulty,
    },
    retail_price: Number(row.retail_price),
    selling_price: Number(row.selling_price),
    discount_percent: discountPercent(row.retail_price, row.selling_price),
    stock_qty: row.stock_qty,
    in_stock: row.stock_qty > 0,
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    image_url: row.image_url,
    gallery_urls: parseJsonArray(row.gallery_urls),
    category: row.category_id
      ? { id: row.category_id, name: row.category_name, slug: row.category_slug }
      : null,
    subcategory: row.subcategory_id
      ? { id: row.subcategory_id, name: row.subcategory_name, slug: row.subcategory_slug }
      : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Load orders with their line items, newest first. `where` must use ? placeholders. */
async function loadOrders(where, params, { limit, offset } = {}) {
  let sql = `SELECT o.* FROM orders o ${where} ORDER BY o.created_at DESC, o.id DESC`;
  const sqlParams = [...params];
  if (limit) {
    sql += ' LIMIT ? OFFSET ?';
    sqlParams.push(limit, offset || 0);
  }
  const orders = await query(sql, sqlParams);
  if (orders.length === 0) return [];

  const ids = orders.map((o) => o.id);
  const items = await query(
    `SELECT oi.id, oi.order_id, oi.product_id, oi.product_name, oi.quantity, oi.unit_price, oi.unit_retail,
            p.slug AS product_slug, p.image_url AS product_image_url
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id IN (${ids.map(() => '?').join(', ')})
      ORDER BY oi.id`,
    ids
  );

  const byOrder = new Map(ids.map((orderId) => [orderId, []]));
  for (const item of items) {
    byOrder.get(item.order_id).push({
      id: item.id,
      product_id: item.product_id,
      product_name: item.product_name,
      product_slug: item.product_slug,
      image_url: item.product_image_url,
      quantity: item.quantity,
      unit_price: Number(item.unit_price),
      unit_retail: item.unit_retail === null ? null : Number(item.unit_retail),
      line_total: Math.round(item.quantity * Number(item.unit_price) * 100) / 100,
    });
  }

  // Online payments, when there are any. An order paid on WhatsApp reads { status: 'none' }.
  const [payments, onlineOn] = await Promise.all([summariesFor(ids), onlineEnabled()]);

  return orders.map((o) => ({
    id: o.id,
    order_code: o.order_code,
    user_id: o.user_id,
    customer_name: o.customer_name,
    phone: o.phone,
    address: o.address,
    city: o.city,
    pincode: o.pincode,
    total_retail: Number(o.total_retail),
    total_amount: Number(o.total_amount),
    savings: Math.round((Number(o.total_retail) - Number(o.total_amount)) * 100) / 100,
    status: o.status,
    notes: o.notes,
    gift_note: o.gift_note,
    tracking_id: o.tracking_id ?? null,
    plant_count: byOrder.get(o.id).reduce((sum, item) => sum + item.quantity, 0),
    created_at: o.created_at,
    items: byOrder.get(o.id),
    payment: {
      ...payments.get(o.id),
      // An unpaid, still-pending order can be paid online for as long as Razorpay is switched on.
      can_pay_online: onlineOn && o.status === 'Pending' && payments.get(o.id).status !== 'paid' && Number(o.total_amount) >= 1,
    },
  }));
}

module.exports = {
  rupees,
  discountPercent,
  formatProduct,
  loadOrders,
  PRODUCT_COLUMNS,
  PRODUCT_JOINS,
};

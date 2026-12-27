const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { discountPercent } = require('../utils/format');
const { evaluateOffers } = require('../utils/offers');

const MAX_QTY_PER_ITEM = 50;

const round2 = (n) => Math.round(n * 100) / 100;

/** Current cart with line totals and a summary. Unavailable lines are flagged and left out of totals. */
async function loadCart(userId) {
  const rows = await query(
    `SELECT ci.product_id, ci.quantity, ci.updated_at,
            p.name, p.slug, p.image_url, p.retail_price, p.selling_price, p.stock_qty, p.is_active
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
      WHERE ci.user_id = ?
      ORDER BY ci.id`,
    [userId]
  );

  let totalRetail = 0;
  let totalAmount = 0;
  let itemCount = 0;

  const items = rows.map((r) => {
    const retail = Number(r.retail_price);
    const selling = Number(r.selling_price);
    let problem = null;
    if (!r.is_active) problem = 'No longer available';
    else if (r.stock_qty === 0) problem = 'Out of stock';
    else if (r.quantity > r.stock_qty) problem = `Only ${r.stock_qty} left in stock`;

    if (!problem) {
      totalRetail += retail * r.quantity;
      totalAmount += selling * r.quantity;
      itemCount += r.quantity;
    }

    return {
      product_id: r.product_id,
      name: r.name,
      slug: r.slug,
      image_url: r.image_url,
      quantity: r.quantity,
      retail_price: retail,
      selling_price: selling,
      discount_percent: discountPercent(retail, selling),
      stock_qty: r.stock_qty,
      line_total: round2(selling * r.quantity),
      is_available: !problem,
      problem,
    };
  });

  return {
    items,
    // Offers count the plants that can actually be ordered.
    offer: await evaluateOffers(itemCount),
    summary: {
      item_count: itemCount,
      total_retail: round2(totalRetail),
      total_amount: round2(totalAmount),
      savings: round2(totalRetail - totalAmount),
      has_unavailable_items: items.some((i) => !i.is_available),
    },
  };
}

async function getSellableProduct(productId) {
  const [product] = await query(
    'SELECT id, name, stock_qty FROM products WHERE id = ? AND is_active = 1',
    [productId]
  );
  if (!product) throw new HttpError(404, 'Plant not found');
  return product;
}

function assertStock(product, quantity) {
  if (product.stock_qty === 0) throw new HttpError(409, `${product.name} is out of stock`);
  if (quantity > product.stock_qty) {
    throw new HttpError(409, `Only ${product.stock_qty} of ${product.name} left in stock`);
  }
}

/** GET /api/cart */
async function getCart(req, res) {
  res.json(await loadCart(req.user.id));
}

/** POST /api/cart  { product_id, quantity = 1 }  Adds to the existing quantity. */
async function addToCart(req, res) {
  const body = req.body || {};
  const productId = v.id(body.product_id, 'product_id');
  const quantity = v.int(body.quantity ?? 1, 'quantity', { min: 1, max: MAX_QTY_PER_ITEM });

  const product = await getSellableProduct(productId);
  const [existing] = await query(
    'SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?',
    [req.user.id, productId]
  );
  const newQty = (existing ? existing.quantity : 0) + quantity;
  if (newQty > MAX_QTY_PER_ITEM) throw new HttpError(400, `You can add at most ${MAX_QTY_PER_ITEM} of one plant`);
  assertStock(product, newQty);

  await query(
    `INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = ?`,
    [req.user.id, productId, newQty, newQty]
  );
  res.status(201).json(await loadCart(req.user.id));
}

/** PATCH /api/cart/:productId  { quantity }  Sets the quantity; 0 removes the line. */
async function updateCartItem(req, res) {
  const productId = v.id(req.params.productId, 'productId');
  const quantity = v.int((req.body || {}).quantity, 'quantity', { min: 0, max: MAX_QTY_PER_ITEM });

  if (quantity === 0) {
    await query('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [req.user.id, productId]);
    return res.json(await loadCart(req.user.id));
  }

  const product = await getSellableProduct(productId);
  assertStock(product, quantity);

  const result = await query(
    'UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?',
    [quantity, req.user.id, productId]
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'This plant is not in your cart');
  res.json(await loadCart(req.user.id));
}

/** DELETE /api/cart/:productId */
async function removeCartItem(req, res) {
  const productId = v.id(req.params.productId, 'productId');
  await query('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [req.user.id, productId]);
  res.json(await loadCart(req.user.id));
}

module.exports = { getCart, addToCart, updateCartItem, removeCartItem };

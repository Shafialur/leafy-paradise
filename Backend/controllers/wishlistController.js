const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { formatProduct, PRODUCT_COLUMNS, PRODUCT_JOINS } = require('../utils/format');

/** GET /api/wishlist */
async function getWishlist(req, res) {
  const rows = await query(
    `SELECT ${PRODUCT_COLUMNS}, w.created_at AS wishlisted_at
       FROM wishlist w
       JOIN products p ON p.id = w.product_id
       ${PRODUCT_JOINS}
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC, w.id DESC`,
    [req.user.id]
  );
  res.json({
    items: rows.map((row) => ({ ...formatProduct(row), wishlisted_at: row.wishlisted_at })),
  });
}

/** POST /api/wishlist  { product_id }  Adds the plant, or removes it if already wishlisted. */
async function toggleWishlist(req, res) {
  const productId = v.id((req.body || {}).product_id, 'product_id');

  const removed = await query('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?', [
    req.user.id,
    productId,
  ]);
  if (removed.affectedRows > 0) {
    return res.json({ product_id: productId, wishlisted: false });
  }

  const [product] = await query('SELECT id FROM products WHERE id = ? AND is_active = 1', [productId]);
  if (!product) throw new HttpError(404, 'Plant not found');

  await query(
    'INSERT INTO wishlist (user_id, product_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE product_id = product_id',
    [req.user.id, productId]
  );
  res.status(201).json({ product_id: productId, wishlisted: true });
}

module.exports = { getWishlist, toggleWishlist };

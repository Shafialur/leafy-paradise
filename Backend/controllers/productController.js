const env = require('../config/env');
const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { formatProduct, PRODUCT_COLUMNS, PRODUCT_JOINS } = require('../utils/format');

const DIFFICULTIES = ['Easy', 'Moderate', 'Expert'];

const SORTS = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.selling_price ASC, p.id ASC',
  price_desc: 'p.selling_price DESC, p.id DESC',
};

/**
 * Build WHERE clause + params from list filters. Shared with the admin list.
 * Every value goes in `params`; only fixed SQL text is concatenated.
 */
function buildProductFilters(q, { includeInactive = false } = {}) {
  const where = [];
  const params = [];

  if (!includeInactive) where.push('p.is_active = 1');

  // Matches a top-level category slug, or a subcategory slug passed by mistake.
  const category = v.queryValue(q.category);
  if (category) {
    where.push('(c.slug = ? OR sc.slug = ?)');
    params.push(category, category);
  }

  const subcategory = v.queryValue(q.subcategory);
  if (subcategory) {
    where.push('sc.slug = ?');
    params.push(subcategory);
  }

  const search = (v.queryValue(q.search) || '').trim().slice(0, 100);
  if (search) {
    const pattern = v.likePattern(search);
    where.push('(p.name LIKE ? OR p.botanical_name LIKE ? OR p.description LIKE ?)');
    params.push(pattern, pattern, pattern);
  }

  if (v.queryValue(q.featured) === 'true') where.push('p.is_featured = 1');

  // "Shop by need" filters: care level and a price ceiling.
  const difficulty = v.queryValue(q.difficulty);
  if (DIFFICULTIES.includes(difficulty)) {
    where.push('p.care_difficulty = ?');
    params.push(difficulty);
  }
  const maxPrice = Number(v.queryValue(q.max_price));
  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    where.push('p.selling_price <= ?');
    params.push(maxPrice);
  }

  // Admin-only filters.
  if (includeInactive) {
    const active = v.queryValue(q.active);
    if (active === 'true' || active === 'false') {
      where.push('p.is_active = ?');
      params.push(active === 'true');
    }
    if (v.queryValue(q.low_stock) === 'true') {
      where.push('p.stock_qty <= ?');
      params.push(env.lowStockThreshold);
    }
  }

  return { whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function listProductsQuery(q, options = {}) {
  const { whereSql, params } = buildProductFilters(q, options);
  const sortKey = v.queryValue(q.sort);
  const orderBy = SORTS[sortKey] || SORTS.newest;
  const { page, limit, offset } = v.pagination(q);

  // The database is a network hop away, so the two queries run side by side
  // rather than one after the other: one wait instead of two.
  const [[{ total }], rows] = await Promise.all([
    query(`SELECT COUNT(*) AS total FROM products p ${PRODUCT_JOINS} ${whereSql}`, params),
    query(
      `SELECT ${PRODUCT_COLUMNS} FROM products p ${PRODUCT_JOINS} ${whereSql}
        ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);

  return {
    products: rows.map(formatProduct),
    pagination: { page, limit, total: Number(total), total_pages: Math.ceil(Number(total) / limit) },
  };
}

/** GET /api/products?category=&subcategory=&search=&featured=true&difficulty=&max_price=&sort=&page=&limit= */
async function listProducts(req, res) {
  res.json(await listProductsQuery(req.query));
}

/** GET /api/products/:slug */
async function getProduct(req, res) {
  const slug = v.str(req.params.slug, 'slug', { max: 180 });
  const [row] = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM products p ${PRODUCT_JOINS} WHERE p.slug = ? AND p.is_active = 1`,
    [slug]
  );
  if (!row) throw new HttpError(404, 'Plant not found');
  res.json({ product: formatProduct(row) });
}

module.exports = { listProducts, getProduct, listProductsQuery };

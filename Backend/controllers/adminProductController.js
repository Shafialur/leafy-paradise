const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { uniqueSlug } = require('../utils/slug');
const { formatProduct, PRODUCT_COLUMNS, PRODUCT_JOINS } = require('../utils/format');
const { listProductsQuery } = require('./productController');

const DIFFICULTIES = ['Easy', 'Moderate', 'Expert'];

/**
 * Parse the product fields present in `body`. Only keys that were sent are
 * returned, so the same parser serves create (all required ones) and PATCH.
 * Keys are fixed column names; they are the only thing concatenated into SQL.
 */
function parseProductFields(body) {
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const out = {};
  if (has('name')) out.name = v.str(body.name, 'name', { max: 160 });
  if (has('slug')) out.slug = v.str(body.slug, 'slug', { optional: true, max: 180 });
  if (has('category_id')) out.category_id = v.id(body.category_id, 'category_id');
  if (has('subcategory_id')) {
    out.subcategory_id = v.isBlank(body.subcategory_id) ? null : v.id(body.subcategory_id, 'subcategory_id');
  }
  if (has('botanical_name')) out.botanical_name = v.str(body.botanical_name, 'botanical_name', { optional: true, max: 160 });
  if (has('description')) out.description = v.str(body.description, 'description', { optional: true, max: 10000 });
  if (has('care_sunlight')) out.care_sunlight = v.str(body.care_sunlight, 'care_sunlight', { optional: true, max: 120 });
  if (has('care_water')) out.care_water = v.str(body.care_water, 'care_water', { optional: true, max: 120 });
  if (has('care_difficulty')) out.care_difficulty = v.oneOf(body.care_difficulty, 'care_difficulty', DIFFICULTIES);
  if (has('retail_price')) out.retail_price = v.price(body.retail_price, 'retail_price');
  if (has('selling_price')) out.selling_price = v.price(body.selling_price, 'selling_price');
  if (has('stock_qty')) out.stock_qty = v.int(body.stock_qty, 'stock_qty', { min: 0, max: 1000000 });
  if (has('is_featured')) out.is_featured = v.bool(body.is_featured, 'is_featured');
  if (has('is_active')) out.is_active = v.bool(body.is_active, 'is_active');
  if (has('image_url')) out.image_url = v.url(body.image_url, 'image_url');
  if (has('gallery_urls')) out.gallery_urls = JSON.stringify(v.urlList(body.gallery_urls, 'gallery_urls'));
  return out;
}

async function assertCategoryPair(categoryId, subcategoryId) {
  const [cat] = await query('SELECT id, parent_id FROM categories WHERE id = ?', [categoryId]);
  if (!cat) throw new HttpError(400, 'category_id does not exist');
  if (cat.parent_id !== null) {
    throw new HttpError(400, 'category_id must be a top-level category; send the subcategory as subcategory_id');
  }
  if (subcategoryId) {
    const [sub] = await query('SELECT id, parent_id FROM categories WHERE id = ?', [subcategoryId]);
    if (!sub || sub.parent_id !== categoryId) {
      throw new HttpError(400, 'subcategory_id must be a subcategory of the chosen category');
    }
  }
}

function assertPrices(retail, selling) {
  if (selling > retail) {
    throw new HttpError(400, 'selling_price cannot be higher than the MRP (retail_price)');
  }
}

async function loadProduct(id) {
  const [row] = await query(`SELECT ${PRODUCT_COLUMNS} FROM products p ${PRODUCT_JOINS} WHERE p.id = ?`, [id]);
  if (!row) throw new HttpError(404, 'Product not found');
  return row;
}

/** GET /api/admin/products  Same filters as the public list, plus inactive products, ?active= and ?low_stock=true */
async function listProducts(req, res) {
  res.json(await listProductsQuery(req.query, { includeInactive: true }));
}

/** GET /api/admin/products/:id */
async function getProduct(req, res) {
  res.json({ product: formatProduct(await loadProduct(v.id(req.params.id))) });
}

/** POST /api/admin/products */
async function createProduct(req, res) {
  const body = req.body || {};
  for (const field of ['name', 'category_id', 'retail_price', 'selling_price']) {
    if (v.isBlank(body[field])) throw new HttpError(400, `${field} is required`);
  }
  const fields = parseProductFields(body);
  fields.subcategory_id = fields.subcategory_id ?? null;
  await assertCategoryPair(fields.category_id, fields.subcategory_id);
  assertPrices(fields.retail_price, fields.selling_price);

  fields.slug = await uniqueSlug('products', fields.slug || fields.name);
  if (!fields.gallery_urls) fields.gallery_urls = JSON.stringify([]);

  const columns = Object.keys(fields);
  const result = await query(
    `INSERT INTO products (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((c) => fields[c])
  );
  res.status(201).json({ product: formatProduct(await loadProduct(result.insertId)) });
}

/** PATCH /api/admin/products/:id  Any subset of fields: price, offer, stock, details, visibility. */
async function updateProduct(req, res) {
  const id = v.id(req.params.id);
  const existing = await loadProduct(id);
  const fields = parseProductFields(req.body || {});
  if (Object.keys(fields).length === 0) throw new HttpError(400, 'No fields to update');

  const categoryId = fields.category_id ?? existing.category_id;
  let subcategoryId = 'subcategory_id' in fields ? fields.subcategory_id : existing.subcategory_id;
  // Moving to another category without naming a subcategory drops the old one.
  if ('category_id' in fields && !('subcategory_id' in fields) && categoryId !== existing.category_id) {
    subcategoryId = null;
    fields.subcategory_id = null;
  }
  if ('category_id' in fields || 'subcategory_id' in fields) {
    await assertCategoryPair(categoryId, subcategoryId);
  }

  assertPrices(
    fields.retail_price ?? Number(existing.retail_price),
    fields.selling_price ?? Number(existing.selling_price)
  );

  // Renaming alone keeps the current slug so shared links don't break.
  // Send slug to change it, or slug: "" to regenerate it from the name.
  if ('slug' in fields) {
    fields.slug = await uniqueSlug('products', fields.slug || fields.name || existing.name, id);
  }

  const columns = Object.keys(fields);
  await query(
    `UPDATE products SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    [...columns.map((c) => fields[c]), id]
  );
  res.json({ product: formatProduct(await loadProduct(id)) });
}

/** DELETE /api/admin/products/:id  Soft delete (hide); add ?hard=true to remove the row for good. */
async function deleteProduct(req, res) {
  const id = v.id(req.params.id);
  const hard = v.queryValue(req.query.hard) === 'true';

  if (hard) {
    // Cart and wishlist rows cascade; order history keeps its name/price snapshot.
    const result = await query('DELETE FROM products WHERE id = ?', [id]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found');
    return res.json({ id, deleted: 'hard' });
  }

  const result = await query('UPDATE products SET is_active = 0, is_featured = 0 WHERE id = ?', [id]);
  if (result.affectedRows === 0) throw new HttpError(404, 'Product not found');
  res.json({ id, deleted: 'soft', note: 'Hidden from the shop. PATCH is_active=true to restore.' });
}

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct };

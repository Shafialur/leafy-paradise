const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { uniqueSlug } = require('../utils/slug');
const { loadCategoryTree } = require('./categoryController');

function parseCategoryFields(body) {
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const out = {};
  if (has('name')) out.name = v.str(body.name, 'name', { max: 120 });
  if (has('slug')) out.slug = v.str(body.slug, 'slug', { optional: true, max: 140 });
  if (has('parent_id')) out.parent_id = v.isBlank(body.parent_id) ? null : v.id(body.parent_id, 'parent_id');
  if (has('description')) out.description = v.str(body.description, 'description', { optional: true, max: 5000 });
  if (has('image_url')) out.image_url = v.url(body.image_url, 'image_url');
  if (has('display_order')) out.display_order = v.int(body.display_order, 'display_order', { min: -100000, max: 100000 });
  return out;
}

async function loadCategory(id) {
  const [cat] = await query(
    'SELECT id, name, slug, parent_id, description, image_url, display_order FROM categories WHERE id = ?',
    [id]
  );
  if (!cat) throw new HttpError(404, 'Category not found');
  return cat;
}

/** Only two levels exist: a parent must itself be top-level. */
async function assertValidParent(parentId, selfId = null) {
  if (parentId === null) return;
  if (parentId === selfId) throw new HttpError(400, 'A category cannot be its own parent');
  const [parent] = await query('SELECT id, parent_id FROM categories WHERE id = ?', [parentId]);
  if (!parent) throw new HttpError(400, 'parent_id does not exist');
  if (parent.parent_id !== null) {
    throw new HttpError(400, 'parent_id must be a top-level category (subcategories cannot have children)');
  }
}

async function usage(id) {
  const [row] = await query(
    `SELECT
       (SELECT COUNT(*) FROM categories WHERE parent_id = ?) AS children,
       (SELECT COUNT(*) FROM products WHERE category_id = ?) AS as_category,
       (SELECT COUNT(*) FROM products WHERE subcategory_id = ?) AS as_subcategory`,
    [id, id, id]
  );
  return {
    children: Number(row.children),
    asCategory: Number(row.as_category),
    asSubcategory: Number(row.as_subcategory),
  };
}

/** GET /api/admin/categories  Tree with counts that include hidden products. */
async function listCategories(req, res) {
  res.json({ categories: await loadCategoryTree({ includeInactive: true }) });
}

/** POST /api/admin/categories  { name, slug?, parent_id?, description?, image_url?, display_order? } */
async function createCategory(req, res) {
  const body = req.body || {};
  if (v.isBlank(body.name)) throw new HttpError(400, 'name is required');
  const fields = parseCategoryFields(body);
  fields.parent_id = fields.parent_id ?? null;
  await assertValidParent(fields.parent_id);
  fields.slug = await uniqueSlug('categories', fields.slug || fields.name);

  const columns = Object.keys(fields);
  const result = await query(
    `INSERT INTO categories (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((c) => fields[c])
  );
  res.status(201).json({ category: await loadCategory(result.insertId) });
}

/** PATCH /api/admin/categories/:id */
async function updateCategory(req, res) {
  const id = v.id(req.params.id);
  const existing = await loadCategory(id);
  const fields = parseCategoryFields(req.body || {});
  if (Object.keys(fields).length === 0) throw new HttpError(400, 'No fields to update');

  if ('parent_id' in fields && fields.parent_id !== existing.parent_id) {
    await assertValidParent(fields.parent_id, id);
    const used = await usage(id);
    if (fields.parent_id !== null && used.children > 0) {
      throw new HttpError(409, `This category has ${used.children} subcategories, so it cannot become a subcategory itself`);
    }
    const plants = used.asCategory + used.asSubcategory;
    if (plants > 0) {
      throw new HttpError(409, `Move the ${plants} plants in this category first, then change its parent`);
    }
  }

  if ('slug' in fields) {
    fields.slug = await uniqueSlug('categories', fields.slug || fields.name || existing.name, id);
  }

  const columns = Object.keys(fields);
  await query(
    `UPDATE categories SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    [...columns.map((c) => fields[c]), id]
  );
  res.json({ category: await loadCategory(id) });
}

/** DELETE /api/admin/categories/:id  Deleting a subcategory un-assigns its plants (they stay in the parent). */
async function deleteCategory(req, res) {
  const id = v.id(req.params.id);
  await loadCategory(id);
  const used = await usage(id);

  if (used.children > 0) {
    throw new HttpError(409, `Delete or move its ${used.children} subcategories first`);
  }
  if (used.asCategory > 0) {
    throw new HttpError(409, `${used.asCategory} plants are in this category; move or delete them first`);
  }

  await query('DELETE FROM categories WHERE id = ?', [id]);
  res.json({ id, deleted: true, plants_unassigned: used.asSubcategory });
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };

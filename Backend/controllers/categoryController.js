const { query } = require('../config/db');

/**
 * Load all categories as a tree: top-level categories, each with a
 * `subcategories` array. `plant_count` counts active products only, unless
 * includeInactive is set (admin view).
 */
async function loadCategoryTree({ includeInactive = false } = {}) {
  const activeFilter = includeInactive ? '' : 'AND p.is_active = 1';
  const rows = await query(
    `SELECT c.id, c.name, c.slug, c.parent_id, c.description, c.image_url, c.display_order,
            (SELECT COUNT(*) FROM products p
              WHERE (p.category_id = c.id OR p.subcategory_id = c.id) ${activeFilter}) AS plant_count
       FROM categories c
      ORDER BY c.display_order, c.name`
  );

  const parents = [];
  const byId = new Map();
  for (const row of rows) {
    const node = { ...row, plant_count: Number(row.plant_count) };
    if (row.parent_id === null) {
      node.subcategories = [];
      parents.push(node);
    }
    byId.set(row.id, node);
  }
  for (const row of rows) {
    if (row.parent_id !== null) {
      const parent = byId.get(row.parent_id);
      if (parent && parent.subcategories) parent.subcategories.push(byId.get(row.id));
    }
  }
  return parents;
}

/** GET /api/categories */
async function listCategories(req, res) {
  res.json({ categories: await loadCategoryTree() });
}

module.exports = { listCategories, loadCategoryTree };

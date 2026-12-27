const { query } = require('../config/db');

function slugify(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/**
 * Return `base` or `base-2`, `base-3`, ... whichever is free in `table`.
 * `table` is a fixed identifier from our code, passed through mysql2's ?? escaping.
 */
async function uniqueSlug(table, base, excludeId = null) {
  const root = slugify(base) || 'item';
  const rows = await query(
    'SELECT slug FROM ?? WHERE (slug = ? OR slug LIKE ?) AND id <> ?',
    [table, root, `${root.replace(/[\\%_]/g, '\\$&')}-%`, excludeId || 0]
  );
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(root)) return root;
  for (let i = 2; ; i += 1) {
    const candidate = `${root}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
}

module.exports = { slugify, uniqueSlug };

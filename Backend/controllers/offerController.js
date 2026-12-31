const env = require('../config/env');
const { query } = require('../config/db');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');
const { onlineEnabled } = require('../utils/payments');

const COLUMNS = 'id, title, description, min_plants, gift_label, is_active, created_at';

function formatOffer(row) {
  return { ...row, is_active: Boolean(row.is_active) };
}

/** Only the keys that were sent, so one parser serves create and PATCH. */
function parseOfferFields(body) {
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const out = {};
  if (has('title')) out.title = v.str(body.title, 'title', { max: 120 });
  if (has('description')) out.description = v.str(body.description, 'description', { optional: true, max: 300 });
  if (has('min_plants')) out.min_plants = v.int(body.min_plants, 'min_plants', { min: 1, max: 100 });
  if (has('gift_label')) out.gift_label = v.str(body.gift_label, 'gift_label', { max: 120 });
  if (has('is_active')) out.is_active = v.bool(body.is_active, 'is_active');
  return out;
}

async function loadOffer(id) {
  const [row] = await query(`SELECT ${COLUMNS} FROM offers WHERE id = ?`, [id]);
  if (!row) throw new HttpError(404, 'Offer not found');
  return formatOffer(row);
}

/**
 * GET /api/offers  The offers customers can earn right now.
 * Every page loads this once, so it also carries the two buying rules the
 * pages word themselves around: the smallest order, and whether paying online
 * is switched on.
 */
async function listOffers(req, res) {
  const [rows, onlinePayment] = await Promise.all([
    query('SELECT id, title, description, min_plants, gift_label FROM offers WHERE is_active = 1 ORDER BY min_plants, id'),
    onlineEnabled(),
  ]);
  res.json({
    offers: rows,
    checkout: { min_order_amount: env.minOrderAmount, online_payment: onlinePayment },
  });
}

/** GET /api/admin/offers  Every offer, including the ones switched off. */
async function adminListOffers(req, res) {
  const rows = await query(`SELECT ${COLUMNS} FROM offers ORDER BY is_active DESC, min_plants, id`);
  res.json({ offers: rows.map(formatOffer) });
}

/** POST /api/admin/offers  { title, description?, min_plants, gift_label, is_active? } */
async function createOffer(req, res) {
  const body = req.body || {};
  for (const field of ['title', 'min_plants', 'gift_label']) {
    if (v.isBlank(body[field])) throw new HttpError(400, `${field} is required`);
  }
  const fields = parseOfferFields(body);
  const columns = Object.keys(fields);
  const result = await query(
    `INSERT INTO offers (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    columns.map((c) => fields[c])
  );
  res.status(201).json({ offer: await loadOffer(result.insertId) });
}

/** PATCH /api/admin/offers/:id  Any subset of fields; { is_active: false } switches an offer off. */
async function updateOffer(req, res) {
  const id = v.id(req.params.id);
  await loadOffer(id);
  const fields = parseOfferFields(req.body || {});
  const columns = Object.keys(fields);
  if (columns.length === 0) throw new HttpError(400, 'No fields to update');
  await query(
    `UPDATE offers SET ${columns.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
    [...columns.map((c) => fields[c]), id]
  );
  res.json({ offer: await loadOffer(id) });
}

/** DELETE /api/admin/offers/:id  Orders that already earned it keep their gift note. */
async function deleteOffer(req, res) {
  const id = v.id(req.params.id);
  const result = await query('DELETE FROM offers WHERE id = ?', [id]);
  if (result.affectedRows === 0) throw new HttpError(404, 'Offer not found');
  res.json({ id, deleted: true });
}

module.exports = { listOffers, adminListOffers, createOffer, updateOffer, deleteOffer };

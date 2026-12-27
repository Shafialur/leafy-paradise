/**
 * Small input validators. Each one coerces a raw request value to the type the
 * SQL layer expects, or throws a 400. Nothing from req.body / req.query reaches
 * a query without passing through one of these.
 */
const HttpError = require('./httpError');

function bad(message) {
  return new HttpError(400, message);
}

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

/** Required (or optional, with { optional: true }) trimmed string. Returns null for a blank optional. */
function str(value, field, { optional = false, max = 255, min = 0 } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw bad(`${field} must be text`);
  const s = String(value).trim();
  if (s.length < min) throw bad(`${field} must be at least ${min} characters`);
  if (s.length > max) throw bad(`${field} must be at most ${max} characters`);
  return s;
}

function int(value, field, { optional = false, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isInteger(n)) throw bad(`${field} must be a whole number`);
  if (n < min) throw bad(`${field} must be at least ${min}`);
  if (n > max) throw bad(`${field} must be at most ${max}`);
  return n;
}

/** Positive integer id, e.g. from a URL param. */
function id(value, field = 'id') {
  return int(value, field, { min: 1, max: 4294967295 });
}

/** Rupee amount with at most 2 decimals, 0 – 99,999,999.99 (fits DECIMAL(10,2)). */
function price(value, field, { optional = false } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < 0) throw bad(`${field} must be a positive amount`);
  if (n > 99999999.99) throw bad(`${field} is too large`);
  if (Math.round(n * 100) !== Number((n * 100).toFixed(6))) throw bad(`${field} can have at most 2 decimals`);
  return Math.round(n * 100) / 100;
}

function bool(value, field, { optional = false } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  if (value === true || value === 1 || value === '1' || value === 'true') return true;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  throw bad(`${field} must be true or false`);
}

function oneOf(value, field, allowed, { optional = false } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw bad(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function email(value, field = 'email') {
  const s = str(value, field, { max: 191 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw bad(`${field} is not a valid email address`);
  return s;
}

/** Indian mobile number. Accepts +91 / 91 / 0 prefixes and spaces or dashes; returns 10 digits. */
function phone(value, field = 'phone', { optional = false } = {}) {
  if (isBlank(value)) {
    if (optional) return null;
    throw bad(`${field} is required`);
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw bad(`${field} must be text`);
  let digits = String(value).replace(/[\s\-()]/g, '').replace(/^\+/, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) throw bad(`${field} must be a valid 10-digit Indian mobile number`);
  return digits;
}

function pincode(value, field = 'pincode') {
  const s = str(value, field, { max: 6 });
  if (!/^[1-9]\d{5}$/.test(s)) throw bad(`${field} must be a valid 6-digit PIN code`);
  return s;
}

/** A URL string (http/https only), or null when optional and blank. */
function url(value, field, { optional = true } = {}) {
  const s = str(value, field, { optional, max: 500 });
  if (s === null) return null;
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    throw bad(`${field} must be a valid URL`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw bad(`${field} must be an http(s) URL`);
  return s;
}

function urlList(value, field, { max = 12 } = {}) {
  if (isBlank(value)) return [];
  if (!Array.isArray(value)) throw bad(`${field} must be an array of URLs`);
  if (value.length > max) throw bad(`${field} can have at most ${max} images`);
  return value.map((v, i) => url(v, `${field}[${i}]`, { optional: false }));
}

/** First value of a query-string param (Express gives an array when it is repeated). */
function queryValue(value) {
  if (Array.isArray(value)) return value[0];
  return typeof value === 'string' ? value : undefined;
}

/** Page/limit from the query string, clamped to sane bounds. */
function pagination(q, { defaultLimit = 24, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(queryValue(q.page), 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(queryValue(q.limit), 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

/** Escape LIKE wildcards so user search text is matched literally. */
function likePattern(text) {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

module.exports = {
  isBlank,
  str,
  int,
  id,
  price,
  bool,
  oneOf,
  email,
  phone,
  pincode,
  url,
  urlList,
  queryValue,
  pagination,
  likePattern,
};

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { query } = require('../config/db');
const HttpError = require('../utils/httpError');

function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

/**
 * Requires `Authorization: Bearer <jwt>`. Loads the user fresh from the DB so a
 * role change or deleted account takes effect immediately, not when the token expires.
 */
async function requireAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Please sign in to continue');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Your session has expired, please sign in again' : 'Invalid session token';
    throw new HttpError(401, message);
  }

  const [user] = await query(
    'SELECT id, name, email, phone, role, avatar_url FROM users WHERE id = ?',
    [Number(payload.sub)]
  );
  if (!user) throw new HttpError(401, 'Account not found, please sign in again');

  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    throw new HttpError(403, 'Admin access only');
  }
  next();
}

module.exports = { signToken, requireAuth, requireAdmin };

const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const { query } = require('../config/db');
const { signToken } = require('../middleware/auth');
const HttpError = require('../utils/httpError');
const v = require('../utils/validate');

const googleClient = new OAuth2Client(env.googleClientId || undefined);
const BCRYPT_ROUNDS = 10;

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatar_url: user.avatar_url,
  };
}

function authResponse(user) {
  return { token: signToken(user), user: publicUser(user) };
}

function isAdminEmail(email) {
  return env.adminEmails.includes(email);
}

async function findUser(column, value) {
  // `column` is always a fixed name chosen below, never user input.
  const [user] = await query(
    `SELECT id, name, email, phone, role, avatar_url, password_hash, google_id FROM users WHERE ${column} = ?`,
    [value]
  );
  return user || null;
}

/** POST /api/auth/signup  { name, email, password, phone? } */
async function signup(req, res) {
  const body = req.body || {};
  const name = v.str(body.name, 'name', { max: 120 });
  const email = v.email(body.email);
  const password = v.str(body.password, 'password', { min: 8, max: 72 });
  const phone = v.phone(body.phone, 'phone', { optional: true });

  // Signup has no email verification, so the admin address may only sign in
  // through Google (which proves ownership). Otherwise anyone could register
  // it with a password first and receive the admin role.
  if (isAdminEmail(email)) {
    throw new HttpError(403, 'This email must sign in with Google');
  }

  const existing = await findUser('email', email);
  if (existing) {
    throw new HttpError(
      409,
      existing.password_hash
        ? 'An account with this email already exists, please log in'
        : 'This email is registered with Google, please use "Sign in with Google"'
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const result = await query(
    'INSERT INTO users (name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, ?)',
    [name, email, passwordHash, phone, 'customer']
  );

  const user = await findUser('id', result.insertId);
  res.status(201).json(authResponse(user));
}

/** POST /api/auth/login  { email, password } */
async function login(req, res) {
  const body = req.body || {};
  const email = v.email(body.email);
  const password = v.str(body.password, 'password', { max: 72 });

  const user = await findUser('email', email);
  if (user && !user.password_hash) {
    throw new HttpError(401, 'This account uses Google Sign-In, please continue with Google');
  }
  const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!ok) throw new HttpError(401, 'Incorrect email or password');

  res.json(authResponse(user));
}

/** POST /api/auth/google  { credential }  (the ID token from Google Identity Services) */
async function google(req, res) {
  if (!env.googleClientId) throw new HttpError(503, 'Google Sign-In is not configured on the server');

  const body = req.body || {};
  const idToken = v.str(body.credential ?? body.idToken, 'credential', { max: 4096 });

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.googleClientId });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Google sign-in failed, please try again');
  }
  if (!payload || !payload.sub || !payload.email) {
    throw new HttpError(401, 'Google sign-in failed, please try again');
  }
  if (!payload.email_verified) {
    throw new HttpError(401, 'Your Google account email is not verified');
  }

  const email = payload.email.toLowerCase();
  const role = isAdminEmail(email) ? 'admin' : 'customer';

  let user = (await findUser('google_id', payload.sub)) || (await findUser('email', email));

  if (!user) {
    try {
      const result = await query(
        'INSERT INTO users (name, email, google_id, avatar_url, role) VALUES (?, ?, ?, ?, ?)',
        [(payload.name || email.split('@')[0]).slice(0, 120), email, payload.sub, payload.picture || null, role]
      );
      user = await findUser('id', result.insertId);
    } catch (err) {
      // Two sign-ins for the same new user raced; use the row the other one created.
      if (err.code !== 'ER_DUP_ENTRY') throw err;
      user = (await findUser('google_id', payload.sub)) || (await findUser('email', email));
    }
  } else {
    const linking = user.google_id !== payload.sub;
    await query(
      `UPDATE users
          SET google_id = ?,
              avatar_url = COALESCE(avatar_url, ?),
              role = IF(? = 'admin', 'admin', role),
              password_hash = IF(?, NULL, password_hash)
        WHERE id = ?`,
      // When Google first vouches for an email that was registered with a
      // password, that password was never verified and could belong to someone
      // who squatted the address. Google now proves ownership, so drop it.
      [payload.sub, payload.picture || null, role, linking, user.id]
    );
    user = await findUser('id', user.id);
  }

  res.json(authResponse(user));
}

/** GET /api/auth/me */
async function me(req, res) {
  res.json({ user: publicUser(req.user) });
}

module.exports = { signup, login, google, me };

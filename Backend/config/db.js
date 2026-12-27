const mysql = require('mysql2/promise');
const env = require('./env');

/**
 * Connection options shared by the app pool and the init-db script.
 * Works against local MySQL 8 and TiDB Cloud Starter (TLS on port 4000).
 */
function connectionOptions(overrides = {}) {
  return {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    ssl: env.db.ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
    // Store and read every TIMESTAMP as UTC so local MySQL (often IST) and
    // TiDB Cloud (UTC) return identical values.
    timezone: 'Z',
    // DECIMAL columns come back as JS numbers instead of strings.
    decimalNumbers: true,
    // Never expand a plain object into `key = value` SQL: a JSON body like
    // {"email": {"a": 1}} is sent as a string instead of altering the query.
    stringifyObjects: true,
    ...overrides,
  };
}

const pool = mysql.createPool(
  connectionOptions({
    waitForConnections: true,
    connectionLimit: env.db.connectionLimit,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
  })
);

// Each new physical connection runs this first, before any other query on it.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

/** Run a parameterised query and return the rows (or the result header for writes). */
async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Run `work(conn)` inside a transaction; commits on success, rolls back on any error. */
async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, withTransaction, connectionOptions };

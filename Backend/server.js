const env = require('./config/env');

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters. Set it in .env (see .env.example).');
  process.exit(1);
}

const app = require('./app');
const { pool } = require('./config/db');

const server = app.listen(env.port, () => {
  console.log(`Leafy Paradise API listening on port ${env.port} (${env.nodeEnv})`);
  console.log(`CORS origins: ${env.frontendUrls.join(', ') || '(none)'}`);
});

// Check the database once at boot so a bad .env shows up immediately.
pool
  .query('SELECT 1')
  .then(() => console.log(`Database connected: ${env.db.host}:${env.db.port}/${env.db.database}`))
  .catch((err) => console.error(`Database connection failed: ${err.message}`));

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

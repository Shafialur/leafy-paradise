/**
 * npm run init-db
 * Creates DB_NAME if it does not exist, runs sql/schema.sql against it, then
 * brings an older database up to date. Safe to run again at any time: it only
 * adds what is missing and never changes or removes data.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');
const { connectionOptions } = require('../config/db');

/**
 * Columns added after the first release. schema.sql already contains them for
 * a fresh database; these statements add them to a database created earlier.
 * (MySQL 8 has no "ADD COLUMN IF NOT EXISTS", so each one is checked first.)
 */
const ADDED_COLUMNS = [
  {
    table: 'orders',
    column: 'gift_note',
    ddl: 'ALTER TABLE orders ADD COLUMN gift_note VARCHAR(300) NULL AFTER notes',
  },
  {
    table: 'orders',
    column: 'tracking_id',
    ddl: 'ALTER TABLE orders ADD COLUMN tracking_id VARCHAR(40) NULL AFTER gift_note',
  },
  {
    table: 'order_items',
    column: 'unit_retail',
    ddl: 'ALTER TABLE order_items ADD COLUMN unit_retail DECIMAL(10,2) NULL AFTER unit_price',
  },
  {
    table: 'site_visits',
    column: 'user_id',
    ddl: 'ALTER TABLE site_visits ADD COLUMN user_id INT UNSIGNED NULL AFTER visitor_id',
    // TiDB cannot index a column inside the statement that adds it, so the index follows on its own.
    then: 'ALTER TABLE site_visits ADD KEY idx_visits_user (user_id)',
  },
];

/** The launch offer. Added once, when the offers table is first created. */
const FIRST_OFFER = {
  title: 'Buy 3 plants, get 1 free',
  description: 'Order any 3 plants together and Moumita adds a surprise plant to your order, free. She picks it herself.',
  min_plants: 3,
  gift_label: '1 surprise plant, free',
};

async function tableExists(conn, table) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = ?',
    [env.db.database, table]
  );
  return rows.length > 0;
}

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?',
    [env.db.database, table, column]
  );
  return rows.length > 0;
}

async function main() {
  const schema = fs.readFileSync(path.join(__dirname, '..', 'sql', 'schema.sql'), 'utf8');

  // Connect without selecting a database so we can create it first.
  const conn = await mysql.createConnection(
    connectionOptions({ database: undefined, multipleStatements: true })
  );

  try {
    console.log(`Connected to ${env.db.host}:${env.db.port} (TLS ${env.db.ssl ? 'on' : 'off'})`);

    // ?? is mysql2's escaped-identifier placeholder.
    await conn.query(
      'CREATE DATABASE IF NOT EXISTS ?? DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      [env.db.database]
    );
    await conn.query('USE ??', [env.db.database]);

    const hadOffers = await tableExists(conn, 'offers');
    await conn.query(schema);

    for (const { table, column, ddl, then } of ADDED_COLUMNS) {
      if (await columnExists(conn, table, column)) continue;
      await conn.query(ddl);
      if (then) await conn.query(then);
      console.log(`Added column ${table}.${column}`);
    }

    // Orders placed before unit_retail existed: fill it from the plant's MRP,
    // or from the price paid when the plant has since been deleted.
    const [filled] = await conn.query(
      `UPDATE order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
          SET oi.unit_retail = COALESCE(p.retail_price, oi.unit_price)
        WHERE oi.unit_retail IS NULL`
    );
    if (filled.affectedRows > 0) console.log(`Filled the MRP on ${filled.affectedRows} existing order lines`);

    if (!hadOffers) {
      await conn.query(
        'INSERT INTO offers (title, description, min_plants, gift_label, is_active) VALUES (?, ?, ?, ?, 1)',
        [FIRST_OFFER.title, FIRST_OFFER.description, FIRST_OFFER.min_plants, FIRST_OFFER.gift_label]
      );
      console.log(`Added the first offer: "${FIRST_OFFER.title}"`);
    }

    const [tables] = await conn.query('SHOW TABLES');
    console.log(`Database "${env.db.database}" is ready with ${tables.length} tables:`);
    for (const row of tables) console.log(`  - ${Object.values(row)[0]}`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('init-db failed:', err.message);
  process.exit(1);
});

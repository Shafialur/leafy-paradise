-- Leafy Paradise schema
-- Compatible with MySQL 8.0+ and TiDB Cloud Starter.
-- Run with `npm run init-db` (creates DB_NAME if missing, then these tables).
-- Every statement is idempotent: re-running it never drops or changes data.
--
-- Collation is set explicitly: TiDB's default for utf8mb4 is the
-- case-sensitive utf8mb4_bin, which would make product search and email
-- lookups behave differently from MySQL.

CREATE TABLE IF NOT EXISTS users (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(120) NOT NULL,
  email          VARCHAR(191) NOT NULL,
  password_hash  VARCHAR(255) NULL,           -- NULL for Google-only accounts
  google_id      VARCHAR(64)  NULL,
  phone          VARCHAR(20)  NULL,
  role           ENUM('customer', 'admin') NOT NULL DEFAULT 'customer',
  avatar_url     VARCHAR(500) NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_google_id (google_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(120) NOT NULL,
  slug           VARCHAR(140) NOT NULL,
  parent_id      INT UNSIGNED NULL,           -- NULL = top-level category
  description    TEXT NULL,
  image_url      VARCHAR(500) NULL,
  display_order  INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  KEY idx_categories_parent (parent_id, display_order),
  CONSTRAINT fk_categories_parent
    FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id      INT UNSIGNED NOT NULL,     -- top-level category
  subcategory_id   INT UNSIGNED NULL,         -- child of category_id
  name             VARCHAR(160) NOT NULL,
  botanical_name   VARCHAR(160) NULL,
  slug             VARCHAR(180) NOT NULL,
  description      TEXT NULL,
  care_sunlight    VARCHAR(120) NULL,
  care_water       VARCHAR(120) NULL,
  care_difficulty  ENUM('Easy', 'Moderate', 'Expert') NOT NULL DEFAULT 'Easy',
  retail_price     DECIMAL(10,2) NOT NULL,    -- standard Indian retail MRP
  selling_price    DECIMAL(10,2) NOT NULL,    -- Leafy Paradise price (<= MRP)
  stock_qty        INT UNSIGNED NOT NULL DEFAULT 0,
  is_featured      BOOLEAN NOT NULL DEFAULT FALSE,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,   -- FALSE = soft-deleted / hidden
  image_url        VARCHAR(500) NULL,
  gallery_urls     JSON NULL,                 -- array of image URLs
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_slug (slug),
  KEY idx_products_category (category_id, is_active),
  KEY idx_products_subcategory (subcategory_id, is_active),
  KEY idx_products_active_featured (is_active, is_featured),
  CONSTRAINT fk_products_category
    FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_products_subcategory
    FOREIGN KEY (subcategory_id) REFERENCES categories (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wishlist (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_wishlist_user_product (user_id, product_id),
  KEY idx_wishlist_product (product_id),
  CONSTRAINT fk_wishlist_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_wishlist_product
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  quantity    INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cart_user_product (user_id, product_id),
  KEY idx_cart_product (product_id),
  CONSTRAINT fk_cart_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_product
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_code     VARCHAR(20)  NOT NULL,       -- e.g. LP-2026-0001
  user_id        INT UNSIGNED NOT NULL,
  customer_name  VARCHAR(120) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  address        VARCHAR(500) NOT NULL,
  city           VARCHAR(80)  NOT NULL,
  pincode        CHAR(6)      NOT NULL,
  total_retail   DECIMAL(12,2) NOT NULL,      -- sum of MRP x qty
  total_amount   DECIMAL(12,2) NOT NULL,      -- sum of selling price x qty
  status         ENUM('Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled')
                 NOT NULL DEFAULT 'Pending',
  notes          TEXT NULL,
  gift_note      VARCHAR(300) NULL,           -- free gift earned through an offer; the admin can edit it
  tracking_id    VARCHAR(40)  NULL,           -- courier tracking ID, added by the admin after dispatch
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_code (order_code),
  KEY idx_orders_user (user_id, created_at),
  KEY idx_orders_status (status, created_at),
  CONSTRAINT fk_orders_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- product_id is nullable so a product can be hard-deleted without losing
-- order history: product_name and unit_price are kept as a snapshot.
CREATE TABLE IF NOT EXISTS order_items (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id      INT UNSIGNED NOT NULL,
  product_id    INT UNSIGNED NULL,
  product_name  VARCHAR(160) NOT NULL,
  quantity      INT UNSIGNED NOT NULL,
  unit_price    DECIMAL(10,2) NOT NULL,
  unit_retail   DECIMAL(10,2) NULL,           -- MRP when the order was placed
  PRIMARY KEY (id),
  KEY idx_order_items_order (order_id),
  KEY idx_order_items_product (product_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per year, used to hand out gap-free order codes (LP-2026-0001,
-- LP-2026-0002, ...). AUTO_INCREMENT can't be used for this because TiDB
-- allocates ids in batches per server, so they jump (1, 30001, ...).
CREATE TABLE IF NOT EXISTS order_counters (
  year      SMALLINT UNSIGNED NOT NULL,
  last_seq  INT UNSIGNED NOT NULL,
  PRIMARY KEY (year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Offers shown to customers. An offer is unlocked when one order holds at
-- least min_plants plants; gift_label says what the customer then receives.
-- The owner adds, edits, switches off and removes them from the admin panel.
CREATE TABLE IF NOT EXISTS offers (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title        VARCHAR(120) NOT NULL,         -- e.g. Buy 3 plants, get 1 free
  description  VARCHAR(300) NULL,
  min_plants   INT UNSIGNED NOT NULL DEFAULT 1,
  gift_label   VARCHAR(120) NOT NULL,         -- e.g. 1 surprise plant, free
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_offers_active (is_active, min_plants)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- site_visits: one row per visit to the shop, read by the admin's Visitors page.
-- A visit is one stretch of browsing: after 30 minutes away, the next page
-- opens a new one. visitor_id is a random code the browser makes for itself, so
-- the same phone coming back tomorrow counts as one visitor with two visits.
-- A guest's visit holds nothing personal: no name, no phone number and no IP
-- address. When the customer was signed in, user_id points at their account,
-- which is how the admin sees a name beside the visit.
CREATE TABLE IF NOT EXISTS site_visits (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id     CHAR(32) NOT NULL,              -- random hex, one per visit
  visitor_id     CHAR(32) NOT NULL,              -- random hex, one per browser
  user_id        INT UNSIGNED NULL,              -- the signed-in customer, NULL for a guest
  started_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  active_seconds INT UNSIGNED NOT NULL DEFAULT 0,       -- time with the shop open and in use
  page_views     SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  landing_path   VARCHAR(120) NOT NULL DEFAULT '/',     -- the first page they opened
  source         VARCHAR(30) NOT NULL DEFAULT 'Direct', -- Instagram, WhatsApp, Google, Direct, ...
  device         VARCHAR(10) NOT NULL DEFAULT 'Phone',  -- Phone, Tablet or Computer
  is_returning   BOOLEAN NOT NULL DEFAULT FALSE,        -- this browser has been here before
  PRIMARY KEY (id),
  UNIQUE KEY uq_visits_session (session_id),
  KEY idx_visits_started (started_at),
  KEY idx_visits_seen (last_seen_at),
  KEY idx_visits_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- order_payments: money that came in online, through Razorpay (UPI apps,
-- cards, netbanking). One row for each time a customer opened Razorpay's
-- window for an order; it turns to 'paid' when the money is captured.
-- An order paid by QR code on WhatsApp has no row here: the owner confirms
-- those by hand, as before.
CREATE TABLE IF NOT EXISTS order_payments (
  id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id             INT UNSIGNED NOT NULL,
  razorpay_order_id    VARCHAR(40)  NOT NULL,          -- order_..., made by Razorpay for this attempt
  amount               DECIMAL(12,2) NOT NULL,         -- rupees the customer was asked to pay
  status               ENUM('created', 'paid') NOT NULL DEFAULT 'created',
  razorpay_payment_id  VARCHAR(40)  NULL,              -- pay_..., set once paid; quote it for a refund
  method               VARCHAR(20)  NULL,              -- upi, card, netbanking, wallet
  created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at              TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_razorpay_order (razorpay_order_id),
  KEY idx_payments_order (order_id),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

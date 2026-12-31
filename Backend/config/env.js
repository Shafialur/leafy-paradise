const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

function list(value) {
  return (value || '')
    .split(',')
    .map((v) => v.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: int(process.env.PORT, 5000),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: int(process.env.DB_PORT, 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'leafy_paradise',
    ssl: String(process.env.DB_SSL).toLowerCase() === 'true',
    connectionLimit: int(process.env.DB_POOL_SIZE, 10),
  },

  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  // One address or several, separated by commas. Each becomes an admin when it signs in with Google.
  adminEmails: (process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),

  frontendUrls: list(process.env.FRONTEND_URL || 'http://localhost:5173'),

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'leafy-paradise/products',
  },

  whatsappNumber: (process.env.WHATSAPP_NUMBER || '').replace(/\D/g, ''),
  lowStockThreshold: int(process.env.LOW_STOCK_THRESHOLD, 5),

  // The smallest order the shop accepts, in rupees. 0 switches the rule off.
  minOrderAmount: Math.max(0, int(process.env.MIN_ORDER_AMOUNT, 299)),

  // Online payment (UPI apps, cards, netbanking). Leave the keys empty and the
  // shop sells by WhatsApp QR code alone, exactly as before.
  razorpay: {
    keyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
    webhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  },
};

module.exports = env;

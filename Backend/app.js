const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// FRONTEND_URL may hold several comma-separated origins (e.g. local dev + production).
app.use(
  cors({
    origin(origin, cb) {
      // No Origin header: curl, uptime monitors, server-to-server calls.
      if (!origin) return cb(null, true);
      cb(null, env.frontendUrls.includes(origin.replace(/\/+$/, '')));
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })
);

// Razorpay signs the exact bytes it sends, so this one route reads its body raw.
// It must sit above the JSON parser, which would otherwise consume the body first.
app.post(
  '/api/payments/razorpay/webhook',
  express.raw({ type: () => true, limit: '200kb' }),
  require('./controllers/paymentController').razorpayWebhook
);

app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/catalog'));
app.use('/api', require('./routes/customer'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
